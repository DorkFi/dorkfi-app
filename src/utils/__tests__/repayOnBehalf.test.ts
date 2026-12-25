import { describe, expect, it } from "vitest";
import {
  beneficiaryAddressFromRoute,
  capRepayOnBehalfAmount,
  normalizeBeneficiaryAddress,
  repayOnBehalfPath,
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
