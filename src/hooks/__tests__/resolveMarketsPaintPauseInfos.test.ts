import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MarketInfo } from "@/services/lendingService";

const applyOnchainPauseToMarketInfos = vi.fn();

vi.mock("@/services/lendingService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/lendingService")>();
  return {
    ...actual,
    applyOnchainPauseToMarketInfos: (
      ...args: Parameters<typeof actual.applyOnchainPauseToMarketInfos>
    ) => applyOnchainPauseToMarketInfos(...args),
  };
});

import {
  resolveMarketsPaintPauseInfos,
  shouldDeferOnchainPauseUntilAfterMarketsPaint,
} from "@/hooks/useOnDemandMarketData";

function market(partial: Partial<MarketInfo> & Pick<MarketInfo, "poolId" | "marketId">): MarketInfo {
  return {
    networkId: "voi-mainnet",
    tokenId: "1",
    tokenContractId: "1",
    ntokenId: "1",
    name: "UNIT",
    symbol: "UNIT",
    decimals: 6,
    collateralFactor: 0.65,
    liquidationThreshold: 0.7,
    reserveFactor: 0.175,
    borrowRate: 0.01,
    slope: 0.4,
    maxTotalDeposits: "0",
    maxTotalBorrows: "0",
    liquidationBonus: 0.125,
    closeFactor: 0.7,
    totalDeposits: "1",
    totalBorrows: "0",
    utilizationRate: 0,
    supplyRate: 0,
    borrowRateCurrent: 0.01,
    price: "1",
    isActive: true,
    isPaused: false,
    lastUpdated: new Date().toISOString(),
    depositIndex: "1",
    borrowIndex: "1",
    ...partial,
  };
}

describe("shouldDeferOnchainPauseUntilAfterMarketsPaint", () => {
  it("defers the chain pause overlay on Voi", () => {
    expect(shouldDeferOnchainPauseUntilAfterMarketsPaint("voi-mainnet")).toBe(
      true
    );
  });

  it("keeps the chain pause overlay on the Algorand first paint", () => {
    expect(
      shouldDeferOnchainPauseUntilAfterMarketsPaint("algorand-mainnet")
    ).toBe(false);
  });
});

describe("resolveMarketsPaintPauseInfos", () => {
  beforeEach(() => {
    applyOnchainPauseToMarketInfos.mockReset();
  });

  it("returns Voi snapshot pause flags without waiting on chain", async () => {
    const infos = [
      market({ poolId: "47139778", marketId: "395614", isPaused: false }),
      market({ poolId: "47139781", marketId: "302222", isPaused: true }),
    ];

    const painted = await resolveMarketsPaintPauseInfos(infos, "voi-mainnet");

    expect(applyOnchainPauseToMarketInfos).not.toHaveBeenCalled();
    expect(painted.map((row) => row.isPaused)).toEqual([false, true]);
  });

  it("awaits the chain pause overlay for Algorand", async () => {
    const infos = [
      market({
        networkId: "algorand-mainnet",
        poolId: "3333688282",
        marketId: "3207744109",
        isPaused: false,
      }),
    ];
    applyOnchainPauseToMarketInfos.mockResolvedValue([
      { ...infos[0], isPaused: true },
    ]);

    const painted = await resolveMarketsPaintPauseInfos(
      infos,
      "algorand-mainnet",
      { bypassCache: true }
    );

    expect(applyOnchainPauseToMarketInfos).toHaveBeenCalledWith(infos, {
      bypassCache: true,
    });
    expect(painted[0]?.isPaused).toBe(true);
  });
});
