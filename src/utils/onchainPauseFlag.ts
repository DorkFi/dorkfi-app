/**
 * Markets and portfolio read pause from chain unless this flag is turned off.
 * Kill-switch: `VITE_USE_ONCHAIN_PAUSE_FLAG=false` or `0`.
 */
export function isOnchainPauseFlagEnabled(
  raw: unknown = import.meta.env.VITE_USE_ONCHAIN_PAUSE_FLAG
): boolean {
  if (raw === "false" || raw === "0" || raw === false) return false;
  return true;
}

/** Prefer the chain pause bit when the on-chain source is enabled and the read succeeded. */
export function resolveMarketPausedFlag(options: {
  apiPaused: unknown;
  chainPaused: boolean | null | undefined;
  useOnchain?: boolean;
}): boolean {
  const useOnchain = options.useOnchain ?? isOnchainPauseFlagEnabled();
  if (useOnchain && typeof options.chainPaused === "boolean") {
    return options.chainPaused;
  }
  return Boolean(options.apiPaused);
}
