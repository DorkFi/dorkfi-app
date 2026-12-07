import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALGORAND_A_MARKET_POOL_ID,
  ALGORAND_A_REWARDS_MIN_EXCESS_ALGO,
  effectiveHasRewards,
  isAlgorandAMarketRewardsEnabled,
  isAlgorandAMarketRewardsSubject,
  marketExcess,
} from "@/constants/algorandAMarketRewards";
import {
  isVoiWadRewardsEnabled,
  isVoiWadRewardsSubject,
  VOI_WAD_REWARDS_CONTRACT_ID,
  VOI_WAD_REWARDS_POOL_ID,
} from "@/constants/voiWadRewards";

function enableAlgorandAMarketRewards() {
  vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "true");
}

describe("marketExcess", () => {
  it("returns supply minus borrow when positive", () => {
    expect(marketExcess(50_000, 10_000)).toBe(40_000);
  });

  it("floors at zero when borrow exceeds supply", () => {
    expect(marketExcess(10_000, 50_000)).toBe(0);
  });

  it("returns 0 for non-finite inputs", () => {
    expect(marketExcess(Number.NaN, 1)).toBe(0);
    expect(marketExcess(1, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("isAlgorandAMarketRewardsSubject", () => {
  it("matches algorand-mainnet A pool only", () => {
    expect(
      isAlgorandAMarketRewardsSubject("algorand-mainnet", ALGORAND_A_MARKET_POOL_ID)
    ).toBe(true);
    expect(
      isAlgorandAMarketRewardsSubject("algorand-mainnet", "3345940978")
    ).toBe(false);
    expect(
      isAlgorandAMarketRewardsSubject("voi-mainnet", ALGORAND_A_MARKET_POOL_ID)
    ).toBe(false);
  });
});

describe("isAlgorandAMarketRewardsEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults off when unset", () => {
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "");
    expect(isAlgorandAMarketRewardsEnabled()).toBe(false);
  });

  it("is off for false and 0", () => {
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "false");
    expect(isAlgorandAMarketRewardsEnabled()).toBe(false);
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "0");
    expect(isAlgorandAMarketRewardsEnabled()).toBe(false);
  });

  it("is on for true and 1", () => {
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "true");
    expect(isAlgorandAMarketRewardsEnabled()).toBe(true);
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "1");
    expect(isAlgorandAMarketRewardsEnabled()).toBe(true);
  });
});

describe("effectiveHasRewards", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns false when config hasRewards is not true", () => {
    expect(
      effectiveHasRewards({
        hasRewards: false,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: 100_000,
        totalBorrow: 0,
      })
    ).toBe(false);
  });

  it("leaves non-A-market rewards unchanged", () => {
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: "47139781",
        totalSupply: 0,
        totalBorrow: 0,
      })
    ).toBe(true);
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "voi-mainnet",
        poolId: "1",
        totalSupply: 0,
        totalBorrow: 0,
      })
    ).toBe(true);
  });

  it("hides Algorand A rewards when the feature flag is off", () => {
    vi.stubEnv("VITE_ENABLE_ALGORAND_A_MARKET_REWARDS", "false");
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: 100_000,
        totalBorrow: 0,
      })
    ).toBe(false);
  });

  it("hides Algorand A rewards when excess is below 30k", () => {
    enableAlgorandAMarketRewards();
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: ALGORAND_A_REWARDS_MIN_EXCESS_ALGO - 1,
        totalBorrow: 0,
      })
    ).toBe(false);
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: 40_000,
        totalBorrow: 15_000,
      })
    ).toBe(false);
  });

  it("shows Algorand A rewards at or above 30k excess", () => {
    enableAlgorandAMarketRewards();
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: ALGORAND_A_REWARDS_MIN_EXCESS_ALGO,
        totalBorrow: 0,
      })
    ).toBe(true);
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
        totalSupply: 100_000,
        totalBorrow: 50_000,
      })
    ).toBe(true);
  });

  it("hides Voi WAD rewards unless the feature flag is on", () => {
    const row = {
      hasRewards: true as const,
      networkId: "voi-mainnet",
      poolId: VOI_WAD_REWARDS_POOL_ID,
      contractId: VOI_WAD_REWARDS_CONTRACT_ID,
      totalSupply: 100_000,
      totalBorrow: 0,
    };
    vi.stubEnv("VITE_ENABLE_VOI_WAD_REWARDS", "false");
    expect(isVoiWadRewardsSubject("voi-mainnet", VOI_WAD_REWARDS_POOL_ID, VOI_WAD_REWARDS_CONTRACT_ID)).toBe(true);
    expect(isVoiWadRewardsEnabled()).toBe(false);
    expect(effectiveHasRewards(row)).toBe(false);
    vi.stubEnv("VITE_ENABLE_VOI_WAD_REWARDS", "true");
    expect(isVoiWadRewardsEnabled()).toBe(true);
    expect(effectiveHasRewards(row)).toBe(true);
    vi.stubEnv("VITE_ENABLE_VOI_WAD_REWARDS", "1");
    expect(effectiveHasRewards(row)).toBe(true);
  });

  it("does not treat the Voi A-market WAD mint as the rewards row", () => {
    expect(
      isVoiWadRewardsSubject("voi-mainnet", "47139778", VOI_WAD_REWARDS_CONTRACT_ID)
    ).toBe(false);
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "voi-mainnet",
        poolId: "47139778",
        contractId: VOI_WAD_REWARDS_CONTRACT_ID,
      })
    ).toBe(true);
  });

  it("treats missing totals as zero excess (hide until loaded)", () => {
    enableAlgorandAMarketRewards();
    expect(
      effectiveHasRewards({
        hasRewards: true,
        networkId: "algorand-mainnet",
        poolId: ALGORAND_A_MARKET_POOL_ID,
      })
    ).toBe(false);
  });
});
