import algosdk from "algosdk";
import { folksFAssetHumanToUnderlyingHuman } from "@/services/folksDepositAdapter";

export const REPAY_ON_BEHALF_PATH = "/repay-on-behalf";

/** Trim and validate an AVM address used as the repay-on-behalf beneficiary. */
export function normalizeBeneficiaryAddress(
  value: string | null | undefined
): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  return algosdk.isValidAddress(trimmed) ? trimmed : null;
}

/**
 * Resolve the beneficiary from `/repay-on-behalf/:address` or `?address=`.
 * Route param wins when both are present.
 */
export function beneficiaryAddressFromRoute(opts: {
  routeAddress?: string | null;
  queryAddress?: string | null;
}): string | null {
  return (
    normalizeBeneficiaryAddress(opts.routeAddress) ??
    normalizeBeneficiaryAddress(opts.queryAddress)
  );
}

export function repayOnBehalfPath(address?: string | null): string {
  const normalized = normalizeBeneficiaryAddress(address);
  return normalized
    ? `${REPAY_ON_BEHALF_PATH}/${normalized}`
    : REPAY_ON_BEHALF_PATH;
}

/** Cap a requested repay to remaining debt and the payer wallet balance. */
export function capRepayOnBehalfAmount(opts: {
  requested: number;
  debt: number;
  walletBalance: number | null;
}): number {
  const requested = Number.isFinite(opts.requested) ? Math.max(0, opts.requested) : 0;
  const debt = Number.isFinite(opts.debt) ? Math.max(0, opts.debt) : 0;
  let capped = Math.min(requested, debt);
  if (opts.walletBalance != null && Number.isFinite(opts.walletBalance)) {
    capped = Math.min(capped, Math.max(0, opts.walletBalance));
  }
  return capped;
}

/** Default repay input: full debt, or the wallet balance when that is smaller. */
export function defaultRepayOnBehalfAmount(
  debt: number,
  walletBalance: number | null
): number {
  return capRepayOnBehalfAmount({
    requested: debt,
    debt,
    walletBalance,
  });
}

/**
 * Refresh unedited repay inputs after wallet balances load.
 * Edited fields stay as the user left them.
 */
export function syncDefaultRepayAmounts(opts: {
  borrows: Array<{ key: string; debt: number }>;
  amounts: Record<string, string>;
  walletBalances: Record<string, number>;
  editedKeys: ReadonlySet<string>;
  walletConnected: boolean;
}): Record<string, string> {
  const next = { ...opts.amounts };
  for (const borrow of opts.borrows) {
    if (opts.editedKeys.has(borrow.key)) continue;
    const hasBalance =
      opts.walletConnected &&
      Object.prototype.hasOwnProperty.call(opts.walletBalances, borrow.key);
    next[borrow.key] = String(
      defaultRepayOnBehalfAmount(
        borrow.debt,
        hasBalance ? opts.walletBalances[borrow.key] : null
      )
    );
  }
  return next;
}

export type RepayOnBehalfFolksRoute = {
  adapterId: string;
  label: string;
  basis: "market_token" | "underlying";
  poolName: string;
  underlyingAssetId: string;
  fAssetId: string;
};

/** Folks repay routes for a market, f-asset wallet first when both exist. */
export function repayOnBehalfFolksRoutes(
  adapters: Array<{
    id?: string;
    name: string;
    label?: string;
    type?: string;
    repayWalletBasis?: "underlying" | "market_token";
    folksParams?: {
      pool?: string;
      assetId?: string;
      fAssetId?: string;
    };
  }>
): RepayOnBehalfFolksRoute[] {
  const routes: RepayOnBehalfFolksRoute[] = [];
  for (const adapter of adapters) {
    if (adapter.type != null && adapter.type !== "folks") continue;
    const poolName = String(adapter.folksParams?.pool ?? "").trim();
    const fAssetId = String(adapter.folksParams?.fAssetId ?? "").trim();
    if (!poolName || !fAssetId) continue;
    const adapterId =
      adapter.id != null && String(adapter.id).trim() !== ""
        ? String(adapter.id).trim()
        : `folks:${poolName}`;
    routes.push({
      adapterId,
      label: String(adapter.label ?? adapter.name).trim() || adapter.name,
      basis: adapter.repayWalletBasis ?? "market_token",
      poolName,
      underlyingAssetId: String(adapter.folksParams?.assetId ?? "").trim(),
      fAssetId,
    });
  }
  return routes.sort((a, b) => {
    if (a.basis === b.basis) return 0;
    return a.basis === "market_token" ? -1 : 1;
  });
}

/** Prefer the f-asset route when that wallet balance can pay; otherwise underlying. */
export function pickRepayOnBehalfAdapterId(
  routes: RepayOnBehalfFolksRoute[],
  balancesByAdapterId: Record<string, number>
): string | null {
  if (routes.length === 0) return null;
  const marketToken = routes.find((route) => route.basis === "market_token");
  const underlying = routes.find((route) => route.basis === "underlying");
  if (marketToken && (balancesByAdapterId[marketToken.adapterId] ?? 0) > 0) {
    return marketToken.adapterId;
  }
  if (underlying && (balancesByAdapterId[underlying.adapterId] ?? 0) > 0) {
    return underlying.adapterId;
  }
  return (marketToken ?? routes[0]).adapterId;
}

/** Debt expressed in the selected pay-asset units. */
export function repayOnBehalfDebtInPayUnits(opts: {
  debt: number;
  basis: "market_token" | "underlying" | "direct";
  mintedFAssetPerOneUnderlying: bigint | null;
  decimals: number;
}): number {
  if (opts.basis !== "underlying") return opts.debt;
  if (
    opts.mintedFAssetPerOneUnderlying == null ||
    opts.mintedFAssetPerOneUnderlying <= 0n
  ) {
    return 0;
  }
  return folksFAssetHumanToUnderlyingHuman(
    opts.debt,
    opts.mintedFAssetPerOneUnderlying,
    opts.decimals
  );
}

export function networkLabel(networkId: string): string {
  if (networkId === "voi-mainnet") return "Voi";
  if (networkId === "algorand-mainnet") return "Algorand";
  if (networkId === "algorand-testnet") return "Algorand Testnet";
  return networkId;
}

/** Replace or drop one repaid market, then keep the list sorted by USD debt. */
export function applyRepaidBorrowRefresh<
  T extends { key: string; debt: number; priceUsd: number },
>(borrows: T[], key: string, next: T | null): T[] {
  const remaining = borrows.filter((borrow) => borrow.key !== key);
  if (next && next.debt > 0) remaining.push(next);
  return remaining.sort((a, b) => b.debt * b.priceUsd - a.debt * a.priceUsd);
}

export const REPAY_ON_BEHALF_RECENT_ADDRESSES_KEY =
  "dorkfi.repayOnBehalfRecentAddresses";

const MAX_RECENT_BENEFICIARY_ADDRESSES = 10;

export type RepayOnBehalfAddressSuggestion = {
  address: string;
  source: "wallet" | "recent";
  label: string;
};

function readStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Previously loaded repay-on-behalf beneficiaries, newest first. */
export function readRecentBeneficiaryAddresses(): string[] {
  const storage = readStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(REPAY_ON_BEHALF_RECENT_ADDRESSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const value of parsed) {
      const address = normalizeBeneficiaryAddress(
        typeof value === "string" ? value : null
      );
      if (!address || seen.has(address)) continue;
      seen.add(address);
      unique.push(address);
      if (unique.length >= MAX_RECENT_BENEFICIARY_ADDRESSES) break;
    }
    return unique;
  } catch {
    return [];
  }
}

/** Remember a loaded beneficiary so the address field can offer it later. */
export function rememberBeneficiaryAddress(address: string): string[] {
  const normalized = normalizeBeneficiaryAddress(address);
  const current = readRecentBeneficiaryAddresses();
  if (!normalized) return current;
  const next = [
    normalized,
    ...current.filter((item) => item !== normalized),
  ].slice(0, MAX_RECENT_BENEFICIARY_ADDRESSES);
  const storage = readStorage();
  if (!storage) return next;
  try {
    storage.setItem(REPAY_ON_BEHALF_RECENT_ADDRESSES_KEY, JSON.stringify(next));
  } catch {
    /* private mode / quota */
  }
  return next;
}

function suggestionMatchesQuery(
  suggestion: RepayOnBehalfAddressSuggestion,
  query: string
): boolean {
  if (!query) return true;
  return (
    suggestion.address.toLowerCase().includes(query) ||
    suggestion.label.toLowerCase().includes(query)
  );
}

/** Wallet accounts first, then previously used beneficiaries that are not already listed. */
export function repayOnBehalfAddressSuggestions(opts: {
  query?: string | null;
  walletAccounts?: Array<{ address?: string | null; name?: string | null }>;
  recentAddresses?: string[];
}): RepayOnBehalfAddressSuggestion[] {
  const query = String(opts.query ?? "")
    .trim()
    .toLowerCase();
  const suggestions: RepayOnBehalfAddressSuggestion[] = [];
  const seen = new Set<string>();

  for (const account of opts.walletAccounts ?? []) {
    const address = normalizeBeneficiaryAddress(account.address);
    if (!address || seen.has(address)) continue;
    seen.add(address);
    const name = String(account.name ?? "").trim();
    suggestions.push({
      address,
      source: "wallet",
      label: name || "Wallet account",
    });
  }

  for (const recent of opts.recentAddresses ?? []) {
    const address = normalizeBeneficiaryAddress(recent);
    if (!address || seen.has(address)) continue;
    seen.add(address);
    suggestions.push({
      address,
      source: "recent",
      label: "Previously used",
    });
  }

  return suggestions.filter((suggestion) =>
    suggestionMatchesQuery(suggestion, query)
  );
}
