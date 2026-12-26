import { describe, expect, it } from "vitest";
import {
  beneficiaryAddressFromRoute,
  capRepayOnBehalfAmount,
  defaultRepayOnBehalfAmount,
  normalizeBeneficiaryAddress,
  repayOnBehalfPath,
  syncDefaultRepayAmounts,
} from "@/utils/repayOnBehalf";

const VALID =
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY5HFKQ";

describe("normalizeBeneficiaryAddress", () => {
  it("accepts a valid AVM address", () => {
    expect(normalizeBeneficiaryAddress(`  ${VALID}  `)).toBe(VALID);
  });

  it("rejects empty and invalid values", () => {
    expect(normalizeBeneficiaryAddress("")).toBeNull();
    expect(normalizeBeneficiaryAddress("not-an-address")).toBeNull();
    expect(normalizeBeneficiaryAddress(null)).toBeNull();
  });
});

describe("beneficiaryAddressFromRoute", () => {
  it("prefers the route param over the query param", () => {
    const other =
      "7777777777777777777777777777777777777777777777777774MSJUVU";
    expect(
      beneficiaryAddressFromRoute({
        routeAddress: VALID,
        queryAddress: other,
      })
    ).toBe(VALID);
  });

  it("falls back to the query param", () => {
    expect(
      beneficiaryAddressFromRoute({
        routeAddress: "",
        queryAddress: VALID,
      })
    ).toBe(VALID);
  });
});

describe("repayOnBehalfPath", () => {
  it("builds the bare page path without an address", () => {
    expect(repayOnBehalfPath()).toBe("/repay-on-behalf");
  });

  it("includes a valid address", () => {
    expect(repayOnBehalfPath(VALID)).toBe(`/repay-on-behalf/${VALID}`);
  });
});

describe("capRepayOnBehalfAmount", () => {
  it("caps to debt and wallet balance", () => {
    expect(
      capRepayOnBehalfAmount({
        requested: 12,
        debt: 10,
        walletBalance: 8,
      })
    ).toBe(8);
  });

  it("ignores wallet balance when it is unknown", () => {
    expect(
      capRepayOnBehalfAmount({
        requested: 4,
        debt: 10,
        walletBalance: null,
      })
    ).toBe(4);
  });
});

describe("defaultRepayOnBehalfAmount", () => {
  it("uses debt when the wallet can cover it", () => {
    expect(defaultRepayOnBehalfAmount(10, 12)).toBe(10);
  });

  it("uses the wallet balance when it is below debt", () => {
    expect(defaultRepayOnBehalfAmount(10, 3.5)).toBe(3.5);
  });
});

describe("syncDefaultRepayAmounts", () => {
  const borrows = [
    { key: "a", debt: 10 },
    { key: "b", debt: 4 },
  ];

  it("caps unedited inputs to the loaded wallet balance", () => {
    expect(
      syncDefaultRepayAmounts({
        borrows,
        amounts: { a: "10", b: "4" },
        walletBalances: { a: 2, b: 9 },
        editedKeys: new Set(),
        walletConnected: true,
      })
    ).toEqual({ a: "2", b: "4" });
  });

  it("leaves edited inputs unchanged", () => {
    expect(
      syncDefaultRepayAmounts({
        borrows,
        amounts: { a: "7", b: "4" },
        walletBalances: { a: 2, b: 1 },
        editedKeys: new Set(["a"]),
        walletConnected: true,
      })
    ).toEqual({ a: "7", b: "1" });
  });

  it("keeps debt as the default while a connected wallet balance is still loading", () => {
    expect(
      syncDefaultRepayAmounts({
        borrows,
        amounts: { a: "10", b: "4" },
        walletBalances: {},
        editedKeys: new Set(),
        walletConnected: true,
      })
    ).toEqual({ a: "10", b: "4" });
  });
});
