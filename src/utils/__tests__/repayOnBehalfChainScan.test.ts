import { describe, expect, it } from "vitest";
import {
  poolNeedsBorrowMarketScan,
  uniqueBorrowMarketJobs,
  uniqueBorrowUserRows,
} from "@/utils/repayOnBehalfChainScan";

describe("poolNeedsBorrowMarketScan", () => {
  it("scans a pool when the global-user read failed", () => {
    expect(
      poolNeedsBorrowMarketScan({
        globalUserReadOk: false,
        totalBorrowValue: "0",
      })
    ).toBe(true);
  });

  it("skips a pool whose global user has no borrow value", () => {
    expect(
      poolNeedsBorrowMarketScan({
        globalUserReadOk: true,
        totalBorrowValue: "0",
      })
    ).toBe(false);
  });

  it("scans a pool whose global user has borrow value", () => {
    expect(
      poolNeedsBorrowMarketScan({
        globalUserReadOk: true,
        totalBorrowValue: "1250",
      })
    ).toBe(true);
  });

  it("scans a pool when the borrow value cannot be parsed", () => {
    expect(
      poolNeedsBorrowMarketScan({
        globalUserReadOk: true,
        totalBorrowValue: "not-a-number",
      })
    ).toBe(true);
  });
});

describe("uniqueBorrowMarketJobs", () => {
  it("keeps the first job when config lists the same market twice", () => {
    expect(
      uniqueBorrowMarketJobs([
        {
          networkId: "algorand-mainnet",
          poolId: "3333688282",
          marketId: "3527735223",
        },
        {
          networkId: "algorand-mainnet",
          poolId: "3333688282",
          marketId: "3210682240",
        },
        {
          networkId: "algorand-mainnet",
          poolId: "3333688282",
          marketId: "3527735223",
        },
      ])
    ).toEqual([
      {
        networkId: "algorand-mainnet",
        poolId: "3333688282",
        marketId: "3527735223",
      },
      {
        networkId: "algorand-mainnet",
        poolId: "3333688282",
        marketId: "3210682240",
      },
    ]);
  });
});

describe("uniqueBorrowUserRows", () => {
  it("drops a repeated pool market row", () => {
    expect(
      uniqueBorrowUserRows([
        {
          network: "algorand-mainnet",
          poolId: "3333688282",
          marketId: "3527735223",
        },
        {
          network: "algorand-mainnet",
          appId: "3333688282",
          underlyingContractId: "3527735223",
        },
      ])
    ).toEqual([
      {
        network: "algorand-mainnet",
        poolId: "3333688282",
        marketId: "3527735223",
      },
    ]);
  });
});
