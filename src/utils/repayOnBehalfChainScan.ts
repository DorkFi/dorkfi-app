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

export function borrowMarketKey(
  networkId: string,
  poolId: string,
  marketId: string
): string {
  return `${networkId}:${poolId}:${marketId}`;
}

/** Keep the first job for each network + pool + market. Config can list the same market twice. */
export function uniqueBorrowMarketJobs<
  T extends { networkId: string; poolId: string; marketId: string },
>(jobs: T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const job of jobs) {
    const key = borrowMarketKey(job.networkId, job.poolId, job.marketId);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(job);
  }
  return unique;
}

/** Keep the first chain row for each network + pool + market. */
export function uniqueBorrowUserRows<
  T extends {
    network?: string;
    poolId?: string | number;
    appId?: string | number;
    marketId?: string | number;
    underlyingContractId?: string | number;
  },
>(rows: T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const row of rows) {
    const networkId = String(row.network ?? "");
    const poolId = String(row.poolId ?? row.appId ?? "");
    const marketId = String(row.marketId ?? row.underlyingContractId ?? "");
    if (!networkId || !poolId || !marketId) continue;
    const key = borrowMarketKey(networkId, poolId, marketId);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  return unique;
}
