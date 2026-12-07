import { isFeatureEnabled } from "@/config";

/** Voi mainnet B market — WAD deposit row with `hasRewards`. */
export const VOI_WAD_REWARDS_POOL_ID = "47139781";

/** WAD / sToken app id for the Voi B-market rewards row. */
export const VOI_WAD_REWARDS_CONTRACT_ID = "47138068";

/**
 * `VITE_ENABLE_VOI_WAD_REWARDS=true|1`. Unset, `false`, and `0` stay off.
 */
export function isVoiWadRewardsEnabled(): boolean {
  return isFeatureEnabled("enableVoiWadRewards");
}

/** True for the Voi mainnet B-market WAD rewards row. */
export function isVoiWadRewardsSubject(
  networkId: string | null | undefined,
  poolId: string | number | null | undefined,
  contractId: string | number | null | undefined
): boolean {
  if (networkId == null || poolId == null || contractId == null) return false;
  return (
    String(networkId).toLowerCase() === "voi-mainnet" &&
    String(poolId) === VOI_WAD_REWARDS_POOL_ID &&
    String(contractId) === VOI_WAD_REWARDS_CONTRACT_ID
  );
}
