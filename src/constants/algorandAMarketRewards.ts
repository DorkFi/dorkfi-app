import { isFeatureEnabled } from "@/config";
import {
  isVoiWadRewardsEnabled,
  isVoiWadRewardsSubject,
} from "@/constants/voiWadRewards";

/**
 * Algorand A market (Prime) pool app id — rewards visibility is gated by a
 * feature flag (default off) and validator excess.
 * @see https://github.com/DorkFi/dorkfi-app/issues/667
 */
export const ALGORAND_A_MARKET_POOL_ID = "3333688282";

/**
 * `VITE_ENABLE_ALGORAND_A_MARKET_REWARDS=true|1`. Unset, `false`, and `0` stay off.
 */
export function isAlgorandAMarketRewardsEnabled(): boolean {
  return isFeatureEnabled("enableAlgorandAMarketRewards");
}

/**
 * Minimum available ALGO (supply − borrow) required to show Algorand A market rewards.
 * Matches the on-chain validator stake requirement.
 */
export const ALGORAND_A_REWARDS_MIN_EXCESS_ALGO = 30_000;

/** Available liquidity (excess) in human token units: max(0, supply − borrow). */
export function marketExcess(
  totalSupply: number,
  totalBorrow: number
): number {
  const supply = Number(totalSupply);
  const borrow = Number(totalBorrow);
  if (!Number.isFinite(supply) || !Number.isFinite(borrow)) return 0;
  return Math.max(0, supply - borrow);
}

/** True for Algorand mainnet A (Prime) pool rewards rows. */
export function isAlgorandAMarketRewardsSubject(
  networkId: string | null | undefined,
  poolId: string | number | null | undefined
): boolean {
  if (networkId == null || poolId == null) return false;
  return (
    String(networkId).toLowerCase() === "algorand-mainnet" &&
    String(poolId) === ALGORAND_A_MARKET_POOL_ID
  );
}

/**
 * Effective `hasRewards` for UI.
 * Algorand A market rewards stay hidden unless {@link isAlgorandAMarketRewardsEnabled}
 * and excess reaches {@link ALGORAND_A_REWARDS_MIN_EXCESS_ALGO}.
 * Voi B-market WAD rewards stay hidden unless {@link isVoiWadRewardsEnabled}.
 * Other markets are unchanged.
 */
export function effectiveHasRewards(options: {
  hasRewards: boolean | undefined;
  networkId: string | null | undefined;
  poolId: string | number | null | undefined;
  contractId?: string | number | null;
  totalSupply?: number;
  totalBorrow?: number;
}): boolean {
  if (options.hasRewards !== true) return false;
  if (
    isVoiWadRewardsSubject(
      options.networkId,
      options.poolId,
      options.contractId
    )
  ) {
    return isVoiWadRewardsEnabled();
  }
  if (!isAlgorandAMarketRewardsSubject(options.networkId, options.poolId)) {
    return true;
  }
  if (!isAlgorandAMarketRewardsEnabled()) return false;
  const excess = marketExcess(
    options.totalSupply ?? 0,
    options.totalBorrow ?? 0
  );
  return excess >= ALGORAND_A_REWARDS_MIN_EXCESS_ALGO;
}
