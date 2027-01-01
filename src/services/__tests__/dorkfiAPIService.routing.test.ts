import { afterEach, describe, expect, it, vi } from "vitest";
import { dorkfiAPIService } from "../dorkfiAPIService";

describe("dorkfiAPIService network routing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("loads Voi market data from the Voi API origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, count: 1, data: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await dorkfiAPIService.getMarketDataByNetwork("voi-mainnet");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://dorkfi.voi.api.nautilus.sh/market-data/voi-mainnet"
    );
  });

  it("loads Algorand market data from Express", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, count: 1, data: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await dorkfiAPIService.getMarketDataByNetwork("algorand-mainnet");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://dorkfi-api.nautilus.sh/market-data/algorand-mainnet"
    );
  });

  it("merges dual-network user payloads from both origins", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes("dorkfi.voi.api.nautilus.sh")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              user: { userAddress: "ABC", networks: ["voi-mainnet"] },
              avatar: null,
              userData: [{ network: "voi-mainnet", marketId: 9 }],
              globalUserData: [{ network: "voi-mainnet", appId: 9 }],
              health: [],
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            user: {
              userAddress: "ABC",
              networks: ["voi-mainnet", "algorand-mainnet"],
            },
            avatar: "https://express.example/a.png",
            userData: [
              { network: "voi-mainnet", marketId: 1 },
              { network: "algorand-mainnet", marketId: 2 },
            ],
            globalUserData: [
              { network: "voi-mainnet", appId: 1 },
              { network: "algorand-mainnet", appId: 2 },
            ],
            health: [],
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await dorkfiAPIService.getUser("ABC");
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));

    expect(urls.some((url) => url.includes("dorkfi.voi.api.nautilus.sh/users/ABC"))).toBe(
      true
    );
    expect(urls.some((url) => url.includes("dorkfi-api.nautilus.sh/users/ABC"))).toBe(
      true
    );
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      avatar: "https://express.example/a.png",
      userData: [
        { network: "algorand-mainnet", marketId: 2 },
        { network: "voi-mainnet", marketId: 9 },
      ],
    });
  });
});
