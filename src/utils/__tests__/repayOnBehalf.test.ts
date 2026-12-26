import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyRepaidBorrowRefresh,
  beneficiaryAddressFromRoute,
  capRepayOnBehalfAmount,
  defaultRepayOnBehalfAmount,
  normalizeBeneficiaryAddress,
  pickRepayOnBehalfAdapterId,
  repayOnBehalfDebtInPayUnits,
  repayOnBehalfFolksRoutes,
  readRecentBeneficiaryAddresses,
  rememberBeneficiaryAddress,
  repayOnBehalfAddressSuggestions,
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

const OTHER =
  "7777777777777777777777777777777777777777777777777774MSJUVU";

function stubLocalStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

describe("recent beneficiary addresses", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores newest addresses first and drops duplicates", () => {
    stubLocalStorage();
    rememberBeneficiaryAddress(VALID);
    rememberBeneficiaryAddress(OTHER);
    rememberBeneficiaryAddress(VALID);
    expect(readRecentBeneficiaryAddresses()).toEqual([VALID, OTHER]);
  });

  it("ignores invalid stored values", () => {
    const store = stubLocalStorage();
    store.set(
      "dorkfi.repayOnBehalfRecentAddresses",
      JSON.stringify(["nope", VALID, VALID])
    );
    expect(readRecentBeneficiaryAddresses()).toEqual([VALID]);
  });
});

describe("repayOnBehalfAddressSuggestions", () => {
  it("lists wallet accounts before previously used addresses", () => {
    expect(
      repayOnBehalfAddressSuggestions({
        walletAccounts: [{ address: VALID, name: "Pera 1" }],
        recentAddresses: [VALID, OTHER],
      })
    ).toEqual([
      { address: VALID, source: "wallet", label: "Pera 1" },
      { address: OTHER, source: "recent", label: "Previously used" },
    ]);
  });

  it("filters suggestions by typed address or label", () => {
    expect(
      repayOnBehalfAddressSuggestions({
        query: "pera",
        walletAccounts: [{ address: VALID, name: "Pera 1" }],
        recentAddresses: [OTHER],
      })
    ).toEqual([{ address: VALID, source: "wallet", label: "Pera 1" }]);
  });
});

describe("applyRepaidBorrowRefresh", () => {
  const rows = [
    { key: "a", debt: 10, priceUsd: 2 },
    { key: "b", debt: 4, priceUsd: 1 },
  ];

  it("updates only the repaid market and keeps the rest", () => {
    expect(
      applyRepaidBorrowRefresh(rows, "a", { key: "a", debt: 3, priceUsd: 2 })
    ).toEqual([
      { key: "a", debt: 3, priceUsd: 2 },
      { key: "b", debt: 4, priceUsd: 1 },
    ]);
  });

  it("drops the repaid market when remaining debt is zero", () => {
    expect(applyRepaidBorrowRefresh(rows, "a", null)).toEqual([
      { key: "b", debt: 4, priceUsd: 1 },
    ]);
  });
});

describe("repayOnBehalf Folks routes", () => {
  const adapters = [
    {
      id: "folks-mainnet-weth-repay-weth",
      name: "wETH",
      type: "folks",
      label: "wETH",
      repayWalletBasis: "underlying" as const,
      folksParams: {
        pool: "WETH",
        assetId: "3495722210",
        fAssetId: "3514808788",
      },
    },
    {
      id: "folks-mainnet-weth-repay-fweth",
      name: "fWETH",
      type: "folks",
      label: "fWETH",
      repayWalletBasis: "market_token" as const,
      folksParams: {
        pool: "WETH",
        assetId: "3495722210",
        fAssetId: "3514808788",
      },
    },
  ];

  it("lists the f-asset route before the underlying route", () => {
    expect(repayOnBehalfFolksRoutes(adapters).map((route) => route.adapterId)).toEqual([
      "folks-mainnet-weth-repay-fweth",
      "folks-mainnet-weth-repay-weth",
    ]);
  });

  it("picks underlying when the wallet has no f-asset", () => {
    const routes = repayOnBehalfFolksRoutes(adapters);
    expect(
      pickRepayOnBehalfAdapterId(routes, {
        "folks-mainnet-weth-repay-fweth": 0,
        "folks-mainnet-weth-repay-weth": 1.2,
      })
    ).toBe("folks-mainnet-weth-repay-weth");
  });

  it("converts f-asset debt into underlying pay units", () => {
    expect(
      repayOnBehalfDebtInPayUnits({
        debt: 1,
        basis: "underlying",
        mintedFAssetPerOneUnderlying: 50_000_000n,
        decimals: 8,
      })
    ).toBe(2);
  });
});
