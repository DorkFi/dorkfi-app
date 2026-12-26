import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { waitForConfirmation } from "algosdk";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DorkFiCard from "@/components/ui/DorkFiCard";
import DorkFiButton from "@/components/ui/DorkFiButton";
import { H1, Body } from "@/components/ui/Typography";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useDorkFiWalletAdapter } from "@/hooks/useDorkFiWalletAdapter";
import { useNetwork } from "@/contexts/NetworkContext";
import { useNumberI18n } from "@/contexts/LocaleSettingsContext";
import {
  getAlgorandNetworkFromNetworkId,
  getAllTokensWithDisplayInfo,
  getFolksAdaptersForPhase,
  isAlgorandCompatibleNetwork,
  resolveTokenConfigFromDisplayToken,
  tokenStandardUsesNativeWalletBalance,
  type NetworkId,
  type TokenStandard,
} from "@/config";
import {
  fetchMarketInfo,
  fetchUserBorrowRowsFromChain,
  fetchUserPositionSnapshotFromChain,
  repayOnBehalf,
} from "@/services/lendingService";
import algorandService, { AlgorandNetwork } from "@/services/algorandService";
import { ARC200Service } from "@/services/arc200Service";
import {
  getCachedAccountInformation,
  getCachedAsaHoldingAtomic,
  invalidateWalletBalanceRpc,
} from "@/utils/walletBalanceRpc";
import { spendableAlgoHumanFromAccount } from "@/utils/algorandWalletBalance";
import { getExplorerTransactionUrl } from "@/utils/explorerLinks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usdPerTokenFromPortfolioMarketRow } from "@/utils/assetDecimals";
import { runWithConcurrency } from "@/utils/runWithConcurrency";
import { estimateFolksDepositMintedFAssetAmount } from "@/services/folksDepositAdapter";
import {
  applyRepaidBorrowRefresh,
  beneficiaryAddressFromRoute,
  capRepayOnBehalfAmount,
  networkLabel,
  normalizeBeneficiaryAddress,
  pickRepayOnBehalfAdapterId,
  readRecentBeneficiaryAddresses,
  rememberBeneficiaryAddress,
  repayOnBehalfAddressSuggestions,
  repayOnBehalfDebtInPayUnits,
  repayOnBehalfFolksRoutes,
  repayOnBehalfPath,
  syncDefaultRepayAmounts,
  type RepayOnBehalfFolksRoute,
} from "@/utils/repayOnBehalf";
import { shortenAddress } from "@/utils/addressUtils";
import {
  borrowMarketKey,
  uniqueBorrowUserRows,
} from "@/utils/repayOnBehalfChainScan";

type BorrowRow = {
  key: string;
  networkId: NetworkId;
  poolId: string;
  marketId: string;
  symbol: string;
  decimals: number;
  tokenStandard: TokenStandard;
  assetId?: string;
  debt: number;
  priceUsd: number;
  logoPath?: string;
  folksRoutes: RepayOnBehalfFolksRoute[];
};

function borrowKey(networkId: string, poolId: string, marketId: string): string {
  return borrowMarketKey(networkId, poolId, marketId);
}

type UserDataLike = {
  network?: string;
  poolId?: string | number;
  appId?: string | number;
  marketId?: string | number;
  underlyingContractId?: string | number;
  scaledBorrows?: string | number;
  borrowIndex?: string | number;
};

const BORROW_INDEX_SCALE = 10n ** 18n;

function debtFromScaledBorrows(
  scaledBorrows: string | number | undefined,
  borrowIndex: string | number | undefined,
  decimals: number
): number {
  try {
    const scaled = BigInt(String(scaledBorrows ?? "0"));
    const index = BigInt(String(borrowIndex ?? "0"));
    if (scaled <= 0n || index <= 0n) return 0;
    const raw = (scaled * index) / BORROW_INDEX_SCALE;
    return Number(raw) / 10 ** decimals;
  } catch {
    return 0;
  }
}

function hasScaledBorrows(row: UserDataLike): boolean {
  try {
    return BigInt(String(row.scaledBorrows ?? "0")) > 0n;
  } catch {
    return false;
  }
}

type LoadProgress = {
  label: string;
  completed: number;
  total: number;
};

function loadProgressPercent(progress: LoadProgress): number {
  if (progress.total <= 0) return 8;
  return Math.min(100, Math.round((progress.completed / progress.total) * 100));
}

async function loadBeneficiaryUserRows(
  address: string,
  onProgress?: (progress: LoadProgress) => void
): Promise<UserDataLike[]> {
  onProgress?.({
    label: "Checking pools on chain…",
    completed: 0,
    total: 0,
  });
  const chainRows = await fetchUserBorrowRowsFromChain(address, onProgress);
  return uniqueBorrowUserRows(chainRows.filter(hasScaledBorrows));
}

async function buildBorrowRow(row: UserDataLike): Promise<BorrowRow | null> {
  const networkId = row.network as NetworkId;
  if (!isAlgorandCompatibleNetwork(networkId)) return null;

  const poolId = String(row.poolId ?? row.appId ?? "");
  const marketId = String(row.marketId ?? row.underlyingContractId ?? "");
  if (!poolId || !marketId) return null;

  const tokens = getAllTokensWithDisplayInfo(networkId);
  const token =
    tokens.find(
      (t) =>
        String(t.underlyingContractId ?? "") === marketId &&
        String(t.poolId ?? "") === poolId
    ) ?? tokens.find((t) => String(t.underlyingContractId ?? "") === marketId);
  if (!token) return null;

  const tokenConfig = resolveTokenConfigFromDisplayToken(networkId, token);
  if (!tokenConfig) return null;

  const decimals = tokenConfig.decimals || token.decimals || 6;
  const marketInfo = await fetchMarketInfo(
    poolId,
    marketId,
    networkId,
    "contract"
  );
  const debt = debtFromScaledBorrows(
    row.scaledBorrows,
    row.borrowIndex ?? marketInfo?.borrowIndex,
    decimals
  );
  if (!(debt > 0)) return null;

  return {
    key: borrowKey(networkId, poolId, marketId),
    networkId,
    poolId,
    marketId,
    symbol: token.symbol,
    decimals,
    tokenStandard: tokenConfig.tokenStandard,
    assetId: tokenConfig.assetId || token.underlyingAssetId,
    debt,
    priceUsd: marketInfo
      ? usdPerTokenFromPortfolioMarketRow(marketInfo, decimals, {
          displaySymbol: token.symbol,
        })
      : 0,
    logoPath: token.logoPath,
    folksRoutes: repayOnBehalfFolksRoutes(
      getFolksAdaptersForPhase(tokenConfig, "repay")
    ),
  };
}

function selectedFolksRoute(
  borrow: BorrowRow,
  adapterId: string | undefined
): RepayOnBehalfFolksRoute | null {
  if (borrow.folksRoutes.length === 0) return null;
  return (
    borrow.folksRoutes.find((route) => route.adapterId === adapterId) ??
    borrow.folksRoutes[0]
  );
}

function payAssetLabel(
  borrow: BorrowRow,
  route: RepayOnBehalfFolksRoute | null
): string {
  return route?.label ?? borrow.symbol;
}

function borrowDebtInPayUnits(
  borrow: BorrowRow,
  route: RepayOnBehalfFolksRoute | null,
  mintRatios: Record<string, bigint>
): number {
  return repayOnBehalfDebtInPayUnits({
    debt: borrow.debt,
    basis: route?.basis ?? "direct",
    mintedFAssetPerOneUnderlying: route
      ? mintRatios[route.poolName] ?? null
      : null,
    decimals: borrow.decimals,
  });
}

async function loadBeneficiaryBorrows(
  address: string,
  onProgress?: (progress: LoadProgress) => void
): Promise<BorrowRow[]> {
  const rows = await loadBeneficiaryUserRows(address, onProgress);
  const total = rows.length;

  if (total === 0) {
    onProgress?.({
      label: "No open borrows found",
      completed: 1,
      total: 1,
    });
    return [];
  }

  onProgress?.({
    label: `Loading markets 0 of ${total}…`,
    completed: 0,
    total,
  });

  const borrows: BorrowRow[] = [];
  let completed = 0;
  await runWithConcurrency(rows, 4, async (row) => {
    try {
      const next = await buildBorrowRow(row);
      if (!next) return;
      if (borrows.some((existing) => existing.key === next.key)) return;
      borrows.push(next);
    } finally {
      completed += 1;
      onProgress?.({
        label: `Loading markets ${completed} of ${total}…`,
        completed,
        total,
      });
    }
  });

  return borrows.sort((a, b) => b.debt * b.priceUsd - a.debt * a.priceUsd);
}

async function refreshRepaidBorrowRow(
  address: string,
  borrow: BorrowRow
): Promise<BorrowRow | null> {
  const snap = await fetchUserPositionSnapshotFromChain(
    address,
    borrow.networkId,
    borrow.poolId,
    borrow.marketId
  );
  if (!snap.userRow) {
    throw new Error("Failed to refresh repaid market");
  }
  if (!hasScaledBorrows(snap.userRow)) return null;
  return buildBorrowRow(snap.userRow);
}

async function fetchPayerWalletBalance(
  payerAddress: string,
  borrow: BorrowRow,
  route?: RepayOnBehalfFolksRoute | null
): Promise<number> {
  const algorandNetwork = getAlgorandNetworkFromNetworkId(borrow.networkId);
  if (!algorandNetwork) return 0;

  const clients = await algorandService.initializeClientsForReads(
    algorandNetwork as AlgorandNetwork
  );

  if (route) {
    const rawAssetId =
      route.basis === "market_token" ? route.fAssetId : route.underlyingAssetId;
    const underlyingIsNative =
      route.basis === "underlying" &&
      (rawAssetId === "" || rawAssetId === "-" || rawAssetId === "0");
    if (underlyingIsNative) {
      const accountInfo = await getCachedAccountInformation(
        clients.algod,
        payerAddress
      );
      return spendableAlgoHumanFromAccount(accountInfo);
    }
    const assetId = Number(rawAssetId);
    if (!Number.isFinite(assetId) || assetId <= 0) return 0;
    const atomic = await getCachedAsaHoldingAtomic(
      clients.algod,
      payerAddress,
      assetId
    );
    return Number(atomic) / 10 ** borrow.decimals;
  }

  if (tokenStandardUsesNativeWalletBalance(borrow.tokenStandard)) {
    const accountInfo = await getCachedAccountInformation(
      clients.algod,
      payerAddress
    );
    return spendableAlgoHumanFromAccount(accountInfo);
  }

  const assetId = Number(borrow.assetId);
  if (
    (borrow.tokenStandard === "asa" ||
      borrow.tokenStandard === "asa-asa" ||
      borrow.tokenStandard === "arc200-exchange") &&
    Number.isFinite(assetId) &&
    assetId > 0
  ) {
    const atomic = await getCachedAsaHoldingAtomic(
      clients.algod,
      payerAddress,
      assetId
    );
    return Number(atomic) / 10 ** borrow.decimals;
  }

  ARC200Service.initialize(clients);
  const raw = await ARC200Service.getBalance(payerAddress, borrow.marketId);
  if (!raw) return 0;
  return Number.parseFloat(ARC200Service.formatBalance(raw, borrow.decimals)) || 0;
}

const RepayOnBehalfPage = () => {
  const navigate = useNavigate();
  const { address: routeAddress } = useParams<{ address?: string }>();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { formatNumber, formatCurrency } = useNumberI18n();
  const { currentNetwork } = useNetwork();
  const {
    activeAccount,
    activeWallet,
    activeWalletAccounts,
    signTransactions,
  } = useDorkFiWalletAdapter();

  const queryAddress = searchParams.get("address");
  const beneficiary = beneficiaryAddressFromRoute({
    routeAddress,
    queryAddress,
  });

  const [addressInput, setAddressInput] = useState(
    routeAddress || queryAddress || ""
  );
  const [addressError, setAddressError] = useState<string | null>(null);
  const [recentAddresses, setRecentAddresses] = useState<string[]>(() =>
    readRecentBeneficiaryAddresses()
  );
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const suggestionBlurTimer = useRef<number | null>(null);
  const [borrows, setBorrows] = useState<BorrowRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<LoadProgress | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadGeneration = useRef(0);
  const editedAmountKeys = useRef(new Set<string>());
  const payerAddressRef = useRef<string | undefined>(undefined);
  const borrowsRef = useRef(borrows);
  borrowsRef.current = borrows;
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [walletBalances, setWalletBalances] = useState<Record<string, number>>(
    {}
  );
  const [routeBalances, setRouteBalances] = useState<
    Record<string, Record<string, number>>
  >({});
  const [selectedAdapterIds, setSelectedAdapterIds] = useState<
    Record<string, string>
  >({});
  const [mintRatios, setMintRatios] = useState<Record<string, bigint>>({});
  const [repayingKey, setRepayingKey] = useState<string | null>(null);
  const selectedAdapterIdsRef = useRef(selectedAdapterIds);
  selectedAdapterIdsRef.current = selectedAdapterIds;
  const mintRatiosRef = useRef(mintRatios);
  mintRatiosRef.current = mintRatios;

  useEffect(() => {
    if (routeAddress || queryAddress) {
      setAddressInput(routeAddress || queryAddress || "");
      return;
    }
    setAddressInput((current) => current || readRecentBeneficiaryAddresses()[0] || "");
  }, [routeAddress, queryAddress]);

  useEffect(() => {
    if (routeAddress) return;
    const fromQuery = normalizeBeneficiaryAddress(queryAddress);
    if (fromQuery) {
      navigate(repayOnBehalfPath(fromQuery), { replace: true });
    }
  }, [navigate, queryAddress, routeAddress]);

  payerAddressRef.current = activeAccount?.address;

  const loadBorrows = useCallback(async (address: string) => {
    const generation = ++loadGeneration.current;
    const payer = payerAddressRef.current;
    if (payer) invalidateWalletBalanceRpc(payer);
    setIsLoading(true);
    setLoadError(null);
    setLoadProgress({
      label: "Checking pools on chain…",
      completed: 0,
      total: 0,
    });
    try {
      const next = await loadBeneficiaryBorrows(address, (progress) => {
        if (loadGeneration.current === generation) {
          setLoadProgress(progress);
        }
      });
      if (loadGeneration.current !== generation) return;
      editedAmountKeys.current = new Set();
      setBorrows(next);
      setSelectedAdapterIds({});
      setRouteBalances({});
      setAmounts(
        Object.fromEntries(next.map((row) => [row.key, String(row.debt)]))
      );
    } catch (error) {
      if (loadGeneration.current !== generation) return;
      setBorrows([]);
      setLoadError(
        error instanceof Error ? error.message : "Failed to load borrows"
      );
    } finally {
      if (loadGeneration.current === generation) {
        setIsLoading(false);
        setLoadProgress(null);
      }
    }
  }, []);

  useEffect(() => {
    if (!beneficiary) {
      setBorrows([]);
      setLoadError(null);
      setLoadProgress(null);
      setIsLoading(false);
      return;
    }
    setRecentAddresses(rememberBeneficiaryAddress(beneficiary));
    void loadBorrows(beneficiary);
  }, [beneficiary, loadBorrows]);

  const borrowKeys = borrows.map((borrow) => borrow.key).join("|");
  const selectedAdapterSignature = borrows
    .map((borrow) => `${borrow.key}:${selectedAdapterIds[borrow.key] ?? ""}`)
    .join("|");

  useEffect(() => {
    const currentBorrows = borrowsRef.current;
    const pools = [
      ...new Set(
        currentBorrows.flatMap((borrow) =>
          borrow.folksRoutes
            .filter((route) => route.basis === "underlying")
            .map((route) => route.poolName)
        )
      ),
    ];
    if (pools.length === 0) {
      setMintRatios({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const next: Record<string, bigint> = {};
      await runWithConcurrency(pools, 3, async (poolName) => {
        try {
          const algorandNetwork = getAlgorandNetworkFromNetworkId(
            "algorand-mainnet"
          );
          if (!algorandNetwork) return;
          const clients = await algorandService.initializeClientsForReads(
            algorandNetwork as AlgorandNetwork
          );
          const borrow = currentBorrows.find((row) =>
            row.folksRoutes.some((route) => route.poolName === poolName)
          );
          const decimals = borrow?.decimals ?? 6;
          const { mintedFAsset } = await estimateFolksDepositMintedFAssetAmount({
            poolName,
            underlyingAmount: 10n ** BigInt(decimals),
            algod: clients.algod,
          });
          next[poolName] = mintedFAsset;
        } catch (error) {
          console.warn("[RepayOnBehalf] Folks mint ratio failed", poolName, error);
        }
      });
      if (!cancelled) setMintRatios(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [borrowKeys]);

  useEffect(() => {
    const payer = activeAccount?.address;
    const currentBorrows = borrowsRef.current;
    if (!payer || currentBorrows.length === 0) {
      setWalletBalances({});
      setRouteBalances({});
      return;
    }

    let cancelled = false;
    void (async () => {
      const nextBalances: Record<string, number> = {};
      const nextRouteBalances: Record<string, Record<string, number>> = {};
      const nextAdapters: Record<string, string> = {
        ...selectedAdapterIdsRef.current,
      };
      await runWithConcurrency(currentBorrows, 4, async (borrow) => {
        if (borrow.folksRoutes.length === 0) {
          try {
            nextBalances[borrow.key] = await fetchPayerWalletBalance(
              payer,
              borrow
            );
          } catch {
            nextBalances[borrow.key] = 0;
          }
          return;
        }
        const byAdapter: Record<string, number> = {};
        await runWithConcurrency(borrow.folksRoutes, 2, async (route) => {
          try {
            byAdapter[route.adapterId] = await fetchPayerWalletBalance(
              payer,
              borrow,
              route
            );
          } catch {
            byAdapter[route.adapterId] = 0;
          }
        });
        nextRouteBalances[borrow.key] = byAdapter;
        const picked =
          nextAdapters[borrow.key] &&
          borrow.folksRoutes.some(
            (route) => route.adapterId === nextAdapters[borrow.key]
          )
            ? nextAdapters[borrow.key]
            : pickRepayOnBehalfAdapterId(borrow.folksRoutes, byAdapter);
        if (picked) nextAdapters[borrow.key] = picked;
        nextBalances[borrow.key] = picked ? byAdapter[picked] ?? 0 : 0;
      });
      if (cancelled) return;
      setRouteBalances(nextRouteBalances);
      setSelectedAdapterIds(nextAdapters);
      setWalletBalances(nextBalances);
    })();

    return () => {
      cancelled = true;
    };
  }, [activeAccount?.address, borrowKeys]);

  useEffect(() => {
    const currentBorrows = borrowsRef.current;
    if (currentBorrows.length === 0) return;
    setWalletBalances((prev) => {
      const next = { ...prev };
      for (const borrow of currentBorrows) {
        const adapterId = selectedAdapterIds[borrow.key];
        const byAdapter = routeBalances[borrow.key];
        if (adapterId && byAdapter && adapterId in byAdapter) {
          next[borrow.key] = byAdapter[adapterId];
        }
      }
      return next;
    });
  }, [selectedAdapterSignature, routeBalances, selectedAdapterIds]);

  useEffect(() => {
    if (borrows.length === 0) return;
    setAmounts((prev) =>
      syncDefaultRepayAmounts({
        borrows: borrows.map((borrow) => ({
          key: borrow.key,
          debt: borrowDebtInPayUnits(
            borrow,
            selectedFolksRoute(borrow, selectedAdapterIds[borrow.key]),
            mintRatios
          ),
        })),
        amounts: prev,
        walletBalances,
        editedKeys: editedAmountKeys.current,
        walletConnected: Boolean(activeAccount?.address),
      })
    );
  }, [
    activeAccount?.address,
    borrows,
    walletBalances,
    selectedAdapterIds,
    mintRatios,
  ]);

  const walletSuggestionAccounts = useMemo(() => {
    const accounts: Array<{ address?: string | null; name?: string | null }> = [];
    if (activeAccount?.address) {
      accounts.push({
        address: activeAccount.address,
        name: activeAccount.name || "Connected wallet",
      });
    }
    for (const account of activeWalletAccounts ?? []) {
      accounts.push({
        address: account.address,
        name: account.name,
      });
    }
    return accounts;
  }, [activeAccount?.address, activeAccount?.name, activeWalletAccounts]);

  const addressSuggestions = useMemo(
    () =>
      repayOnBehalfAddressSuggestions({
        query: normalizeBeneficiaryAddress(addressInput) ? "" : addressInput,
        walletAccounts: walletSuggestionAccounts,
        recentAddresses,
      }),
    [addressInput, recentAddresses, walletSuggestionAccounts]
  );

  const loadAddress = (value: string) => {
    const normalized = normalizeBeneficiaryAddress(value);
    if (!normalized) {
      setAddressError("Enter a valid Algorand or Voi address.");
      return;
    }
    setAddressError(null);
    setSuggestionsOpen(false);
    setAddressInput(normalized);
    setRecentAddresses(rememberBeneficiaryAddress(normalized));
    if (normalized === beneficiary) {
      void loadBorrows(normalized);
      return;
    }
    navigate(repayOnBehalfPath(normalized));
  };

  const lookupAddress = () => {
    loadAddress(addressInput);
  };

  const openSuggestions = () => {
    if (suggestionBlurTimer.current != null) {
      window.clearTimeout(suggestionBlurTimer.current);
      suggestionBlurTimer.current = null;
    }
    setSuggestionsOpen(true);
  };

  const closeSuggestionsSoon = () => {
    if (suggestionBlurTimer.current != null) {
      window.clearTimeout(suggestionBlurTimer.current);
    }
    suggestionBlurTimer.current = window.setTimeout(() => {
      setSuggestionsOpen(false);
      suggestionBlurTimer.current = null;
    }, 120);
  };

  const handleRepay = async (borrow: BorrowRow) => {
    if (!beneficiary) return;
    if (!activeAccount?.address) {
      toast({
        title: "Connect a wallet",
        description: "Connect the wallet that will pay this debt.",
        variant: "destructive",
      });
      return;
    }

    const route = selectedFolksRoute(
      borrow,
      selectedAdapterIds[borrow.key]
    );
    const requested = Number.parseFloat(amounts[borrow.key] ?? "");
    const walletBalance = walletBalances[borrow.key] ?? null;
    const amount = capRepayOnBehalfAmount({
      requested,
      debt: borrowDebtInPayUnits(borrow, route, mintRatios),
      walletBalance,
    });

    if (!(amount > 0)) {
      toast({
        title: "Invalid amount",
        description: "Enter an amount greater than zero that your wallet can cover.",
        variant: "destructive",
      });
      return;
    }

    try {
      setRepayingKey(borrow.key);
      const result = await repayOnBehalf(
        borrow.poolId,
        borrow.marketId,
        borrow.tokenStandard,
        amount.toString(),
        activeAccount.address,
        beneficiary,
        borrow.networkId,
        route ? { repayAdapterId: route.adapterId } : undefined
      );

      if (!result.success || !("txns" in result)) {
        throw new Error(
          ("error" in result && result.error) || "Failed to build repay transaction"
        );
      }

      toast({
        title: "Please sign transaction",
        description: `Please open ${activeWallet?.metadata?.name || "your wallet"} and sign the transaction`,
        duration: 10000,
      });

      const stxns = await signTransactions(
        result.txns.map((txn: string) =>
          Uint8Array.from(atob(txn), (c) => c.charCodeAt(0))
        )
      );

      const algorandNetwork = getAlgorandNetworkFromNetworkId(borrow.networkId);
      if (!algorandNetwork) {
        throw new Error(`Invalid network: ${borrow.networkId}`);
      }
      const clients = await algorandService.initializeClientsForTransactions(
        algorandNetwork as AlgorandNetwork
      );
      const sent = await clients.algod.sendRawTransaction(stxns).do();
      await waitForConfirmation(clients.algod, sent.txid, 4);

      toast({
        title: "Repay on behalf complete",
        description: (
          <a
            href={getExplorerTransactionUrl(borrow.networkId, sent.txid)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            View transaction
          </a>
        ),
      });

      const payer = activeAccount.address;
      invalidateWalletBalanceRpc(payer);
      try {
        const nextRow = await refreshRepaidBorrowRow(beneficiary, borrow);
        setBorrows((prev) =>
          applyRepaidBorrowRefresh(prev, borrow.key, nextRow)
        );
        editedAmountKeys.current.delete(borrow.key);
        if (nextRow) {
          const nextRoute = selectedFolksRoute(
            nextRow,
            selectedAdapterIds[borrow.key]
          );
          let nextBalance = 0;
          try {
            nextBalance = await fetchPayerWalletBalance(
              payer,
              nextRow,
              nextRoute
            );
          } catch {
            nextBalance = 0;
          }
          setWalletBalances((prev) => ({
            ...prev,
            [nextRow.key]: nextBalance,
          }));
          if (nextRoute) {
            setRouteBalances((prev) => ({
              ...prev,
              [nextRow.key]: {
                ...(prev[nextRow.key] ?? {}),
                [nextRoute.adapterId]: nextBalance,
              },
            }));
          }
        } else {
          setWalletBalances((prev) => {
            const next = { ...prev };
            delete next[borrow.key];
            return next;
          });
          setAmounts((prev) => {
            const next = { ...prev };
            delete next[borrow.key];
            return next;
          });
        }
      } catch (refreshError) {
        console.warn(
          "[RepayOnBehalf] repaid market refresh failed",
          refreshError
        );
        await loadBorrows(beneficiary);
      }
    } catch (error) {
      toast({
        title: "Repay failed",
        description:
          error instanceof Error ? error.message : "Repay on behalf failed",
        variant: "destructive",
      });
    } finally {
      setRepayingKey(null);
    }
  };

  const payerAddress = activeAccount?.address;
  const showingInvalidRouteAddress = Boolean(
    (routeAddress || queryAddress) && !beneficiary
  );

  const emptyMessage = useMemo(() => {
    if (!beneficiary) return null;
    if (isLoading) return null;
    if (loadError) return loadError;
    if (borrows.length === 0) return "This address has no open borrows.";
    return null;
  }, [beneficiary, borrows.length, isLoading, loadError]);

  return (
    <div className="min-h-screen bg-background relative">
      <div className="absolute inset-0 light-mode-beach-bg dark:hidden" />
      <div className="absolute inset-0 beach-overlay dark:hidden" />
      <div className="absolute inset-0 z-0 hidden dark:block dorkfi-dark-bg-with-overlay" />

      <Header />

      <main className="max-w-[1200px] mx-auto px-2 sm:px-4 md:px-6 py-4 md:py-8 relative z-10">
        <div className="space-y-4 sm:space-y-6">
          <DorkFiCard className="p-6 md:p-8">
            <H1 className="text-2xl md:text-3xl mb-2">Repay on Behalf</H1>
            <Body className="text-sm text-muted-foreground mb-6">
              Pay down another account&apos;s borrow. Your wallet supplies the
              tokens, and the beneficiary&apos;s debt is reduced. Open this page
              directly, or use{" "}
              <span className="font-mono text-xs">
                /repay-on-behalf/&lt;address&gt;
              </span>{" "}
              or{" "}
              <span className="font-mono text-xs">
                /repay-on-behalf?address=&lt;address&gt;
              </span>
              .
            </Body>

            <div className="space-y-2">
              <Label htmlFor="beneficiary-address">Beneficiary address</Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Input
                    id="beneficiary-address"
                    value={addressInput}
                    onChange={(e) => {
                      setAddressInput(e.target.value);
                      setAddressError(null);
                      setSuggestionsOpen(true);
                    }}
                    onFocus={openSuggestions}
                    onClick={openSuggestions}
                    onBlur={closeSuggestionsSoon}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") lookupAddress();
                      if (e.key === "Escape") setSuggestionsOpen(false);
                    }}
                    placeholder="Algorand or Voi address"
                    className="font-mono"
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={suggestionsOpen}
                    aria-controls="beneficiary-address-suggestions"
                    aria-autocomplete="list"
                  />
                  {suggestionsOpen && addressSuggestions.length > 0 && (
                    <ul
                      id="beneficiary-address-suggestions"
                      role="listbox"
                      className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-background py-1 shadow-md"
                    >
                      {addressSuggestions.map((suggestion) => (
                        <li key={`${suggestion.source}:${suggestion.address}`}>
                          <button
                            type="button"
                            role="option"
                            className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-muted"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => loadAddress(suggestion.address)}
                          >
                            <span className="text-xs text-muted-foreground">
                              {suggestion.label} · {shortenAddress(suggestion.address)}
                            </span>
                            <span className="font-mono text-xs break-all">
                              {suggestion.address}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <DorkFiButton
                  type="button"
                  variant="primary"
                  onClick={lookupAddress}
                  disabled={isLoading}
                  className="min-w-0 sm:w-auto"
                >
                  {isLoading ? "Loading…" : "Load borrows"}
                </DorkFiButton>
              </div>
              {addressError && (
                <p className="text-sm text-red-500">{addressError}</p>
              )}
              {showingInvalidRouteAddress && (
                <p className="text-sm text-red-500">
                  The address in the URL is not a valid Algorand or Voi address.
                </p>
              )}
            </div>
          </DorkFiCard>

          {beneficiary && (
            <DorkFiCard className="p-6 md:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <p className="text-sm text-muted-foreground">Beneficiary</p>
                  <p className="font-mono text-sm break-all">{beneficiary}</p>
                </div>
                <Link
                  to={`/portfolio/${beneficiary}`}
                  className="text-sm text-ocean-teal hover:underline"
                >
                  View portfolio
                </Link>
              </div>

              {!payerAddress && (
                <p className="text-sm text-muted-foreground mb-4">
                  Connect a wallet to repay. The connected wallet pays; the
                  beneficiary keeps their collateral.
                </p>
              )}

              {isLoading ? (
                <div className="space-y-3" aria-live="polite">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {loadProgress?.label ?? "Loading borrows…"}
                    </span>
                  </div>
                  <Progress
                    value={
                      loadProgress ? loadProgressPercent(loadProgress) : 8
                    }
                    className="h-2"
                  />
                  {loadProgress && loadProgress.total > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {loadProgress.completed} / {loadProgress.total}
                    </p>
                  )}
                </div>
              ) : emptyMessage ? (
                <p className="text-sm text-muted-foreground">{emptyMessage}</p>
              ) : (
                <div className="space-y-4">
                  {borrows.map((borrow) => {
                    const route = selectedFolksRoute(
                      borrow,
                      selectedAdapterIds[borrow.key]
                    );
                    const walletBalance = walletBalances[borrow.key];
                    const payDebt = borrowDebtInPayUnits(
                      borrow,
                      route,
                      mintRatios
                    );
                    const maxAmount = capRepayOnBehalfAmount({
                      requested: payDebt,
                      debt: payDebt,
                      walletBalance:
                        walletBalance == null ? null : walletBalance,
                    });
                    const paySymbol = payAssetLabel(borrow, route);
                    const networkMismatch =
                      Boolean(payerAddress) &&
                      currentNetwork !== borrow.networkId;

                    return (
                      <div
                        key={borrow.key}
                        className="rounded-lg border border-border/60 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {borrow.logoPath && (
                              <img
                                src={borrow.logoPath}
                                alt=""
                                className="w-8 h-8 rounded-full"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium">{borrow.symbol}</p>
                              <p className="text-xs text-muted-foreground">
                                {networkLabel(borrow.networkId)} · pool{" "}
                                {borrow.poolId}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">
                              {formatNumber(borrow.debt, {
                                maximumFractionDigits: 6,
                              })}{" "}
                              {borrow.symbol}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {borrow.priceUsd > 0
                                ? formatCurrency(borrow.debt * borrow.priceUsd, "USD", {
                                    maximumFractionDigits: 2,
                                  })
                                : "Price unavailable"}
                            </p>
                          </div>
                        </div>

                        {borrow.folksRoutes.length > 1 && (
                          <div className="space-y-1">
                            <Label htmlFor={`pay-with-${borrow.key}`}>
                              Pay with
                            </Label>
                            <Select
                              value={
                                selectedAdapterIds[borrow.key] ??
                                borrow.folksRoutes[0]?.adapterId
                              }
                              onValueChange={(value) => {
                                editedAmountKeys.current.delete(borrow.key);
                                setSelectedAdapterIds((prev) => ({
                                  ...prev,
                                  [borrow.key]: value,
                                }));
                              }}
                            >
                              <SelectTrigger id={`pay-with-${borrow.key}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {borrow.folksRoutes.map((folksRoute) => (
                                  <SelectItem
                                    key={folksRoute.adapterId}
                                    value={folksRoute.adapterId}
                                  >
                                    {folksRoute.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {payerAddress && (
                          <p className="text-xs text-muted-foreground">
                            Your wallet:{" "}
                            {walletBalance == null
                              ? "Loading…"
                              : `${formatNumber(walletBalance, {
                                  maximumFractionDigits: 6,
                                })} ${paySymbol}`}
                          </p>
                        )}

                        {networkMismatch && (
                          <p className="text-xs text-amber-600 dark:text-amber-400">
                            Switch the app network to{" "}
                            {networkLabel(borrow.networkId)} before signing.
                          </p>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <Input
                            value={amounts[borrow.key] ?? ""}
                            onChange={(e) => {
                              editedAmountKeys.current.add(borrow.key);
                              setAmounts((prev) => ({
                                ...prev,
                                [borrow.key]: e.target.value,
                              }));
                            }}
                            inputMode="decimal"
                            aria-label={`Repay amount for ${borrow.symbol} in ${paySymbol}`}
                          />
                          <DorkFiButton
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              editedAmountKeys.current.add(borrow.key);
                              setAmounts((prev) => ({
                                ...prev,
                                [borrow.key]: String(maxAmount),
                              }));
                            }}
                            className="min-w-0"
                          >
                            Max
                          </DorkFiButton>
                          <DorkFiButton
                            type="button"
                            variant="primary"
                            disabled={
                              !payerAddress ||
                              Boolean(repayingKey) ||
                              maxAmount <= 0
                            }
                            onClick={() => void handleRepay(borrow)}
                            className="min-w-0"
                          >
                            {repayingKey === borrow.key
                              ? "Processing…"
                              : "Repay"}
                          </DorkFiButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </DorkFiCard>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default RepayOnBehalfPage;
