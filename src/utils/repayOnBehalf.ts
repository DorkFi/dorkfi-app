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

export function networkLabel(networkId: string): string {
  if (networkId === "voi-mainnet") return "Voi";
  if (networkId === "algorand-mainnet") return "Algorand";
  if (networkId === "algorand-testnet") return "Algorand Testnet";
  return networkId;
}
