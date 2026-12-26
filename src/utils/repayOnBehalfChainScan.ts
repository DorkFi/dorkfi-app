/**
 * Decide whether repay-on-behalf should `get_user` every market in a pool.
 * A failed global-user read scans the pool so a chain fallback still finds debt.
 * A successful read with zero borrow value skips the pool.
 */
export function poolNeedsBorrowMarketScan(opts: {
  globalUserReadOk: boolean;
  totalBorrowValue?: string | number | bigint | null;
}): boolean {
  if (!opts.globalUserReadOk) return true;
  try {
    return BigInt(String(opts.totalBorrowValue ?? "0")) > 0n;
  } catch {
    return true;
  }
}
