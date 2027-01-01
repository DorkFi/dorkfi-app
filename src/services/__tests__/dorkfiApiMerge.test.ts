import { describe, expect, it } from "vitest";
import {
  mergeActivityResponse,
  mergeGrowthResponse,
  mergeListResponse,
  mergeNetworkTotalsResponse,
  mergeUserResponse,
} from "../dorkfiApiMerge";

describe("dorkfiApiMerge", () => {
  it("keeps Algorand facade rows and Voi facade rows", () => {
    const merged = mergeListResponse(
      {
        success: true,
        data: [
          { network: "voi-mainnet", marketId: 1 },
          { network: "algorand-mainnet", marketId: 2 },
        ],
      },
      {
        success: true,
        data: [{ network: "voi-mainnet", marketId: 9 }],
      }
    );
    expect(merged.data).toEqual([
      { network: "algorand-mainnet", marketId: 2 },
      { network: "voi-mainnet", marketId: 9 },
    ]);
  });

  it("does not invent Voi rows from the Algorand origin", () => {
    const merged = mergeListResponse(
      {
        success: true,
        data: [{ network: "algorand-mainnet", marketId: 2 }],
      },
      null
    );
    expect(merged.data).toEqual([{ network: "algorand-mainnet", marketId: 2 }]);
  });

  it("merges a dual-network user from Algorand facade plus Voi facade", () => {
    const merged = mergeUserResponse(
      {
        success: true,
        data: {
          user: {
            userAddress: "ABC",
            networks: ["algorand-mainnet"],
          },
          avatar: "https://algorand.example/a.png",
          userData: [{ network: "algorand-mainnet", marketId: 2 }],
          globalUserData: [{ network: "algorand-mainnet", appId: 2 }],
          health: [{ network: "algorand-mainnet", appId: 2 }],
        },
      },
      {
        success: true,
        data: {
          user: { userAddress: "ABC", networks: ["voi-mainnet"] },
          avatar: null,
          userData: [{ network: "voi-mainnet", marketId: 9 }],
          globalUserData: [{ network: "voi-mainnet", appId: 9 }],
          health: [{ network: "voi-mainnet", appId: 9 }],
        },
      }
    );

    expect(merged.success).toBe(true);
    expect(merged.data?.avatar).toBe("https://algorand.example/a.png");
    expect(merged.data?.userData).toEqual([
      { network: "algorand-mainnet", marketId: 2 },
      { network: "voi-mainnet", marketId: 9 },
    ]);
    expect((merged.data?.user as { networks: string[] }).networks).toEqual([
      "algorand-mainnet",
      "voi-mainnet",
    ]);
  });

  it("keeps Algorand user rows when the Voi user payload is missing", () => {
    const merged = mergeUserResponse(
      {
        success: true,
        data: {
          user: { networks: ["algorand-mainnet"] },
          userData: [{ network: "algorand-mainnet", marketId: 2 }],
        },
      },
      { success: false, error: "User not found" }
    );
    expect(merged.success).toBe(true);
    expect(merged.data?.userData).toEqual([
      { network: "algorand-mainnet", marketId: 2 },
    ]);
  });

  it("sums Algorand facade TVL with Voi facade TVL", () => {
    const merged = mergeNetworkTotalsResponse(
      {
        success: true,
        data: {
          totalTVL: 20,
          networks: [{ network: "algorand-mainnet", tvl: 20 }],
        },
      },
      {
        success: true,
        data: {
          totalTVL: 81,
          networks: [{ network: "voi-mainnet", tvl: 81 }],
        },
      },
      "totalTVL",
      "tvl"
    );
    expect((merged.data as { totalTVL: number }).totalTVL).toBe(101);
  });

  it("merges growth points by UTC date", () => {
    const merged = mergeGrowthResponse(
      {
        success: true,
        data: {
          dataPoints: [{ timestamp: Date.UTC(2026, 11, 30), tvl: 20 }],
        },
      },
      {
        success: true,
        data: {
          dataPoints: [{ timestamp: Date.UTC(2026, 11, 30, 8), tvl: 80 }],
        },
      },
      ["tvl", "value"]
    );
    const points = (merged.data as { dataPoints: Array<{ tvl: number }> })
      .dataPoints;
    expect(points).toHaveLength(1);
    expect(points[0]?.tvl).toBe(100);
  });

  it("concatenates activity rows from both origins", () => {
    const merged = mergeActivityResponse(
      {
        success: true,
        data: { deposits: [{ network: "algorand-mainnet", round: 1 }] },
      },
      {
        success: true,
        data: { deposits: [{ network: "voi-mainnet", round: 2 }] },
      },
      "deposits"
    );
    expect((merged.data as { deposits: unknown[] }).deposits).toHaveLength(2);
  });
});
