import { describe, expect, it } from "vitest";
import { poolNeedsBorrowMarketScan } from "@/utils/repayOnBehalfChainScan";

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
