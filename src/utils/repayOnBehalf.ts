import algosdk from "algosdk";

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

export function networkLabel(networkId: string): string {
  if (networkId === "voi-mainnet") return "Voi";
  if (networkId === "algorand-mainnet") return "Algorand";
  if (networkId === "algorand-testnet") return "Algorand Testnet";
  return networkId;
}
