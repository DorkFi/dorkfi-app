import { afterEach, describe, expect, it, vi } from "vitest";
import { __resetRpcReadCacheForTests } from "@/utils/rpcReadCache";

const getMarketDataByNetwork = vi.fn();

vi.mock("@/services/dorkfiAPIService", () => {
  const api = {
    getMarketDataByNetwork: (...args: unknown[]) =>
      getMarketDataByNetwork(...args),
  };
  return { dorkfiAPIService: api, default: api };
});

import { fetchBulkApiMarketDataMap } from "@/services/lendingService";

describe("fetchBulkApiMarketDataMap", () => {
  afterEach(() => {
    getMarketDataByNetwork.mockReset();
    __resetRpcReadCacheForTests();
  });

  it("dedupes concurrent Voi bulk GETs", async () => {
    getMarketDataByNetwork.mockResolvedValue({
      success: true,
      data: [{ appId: 47139778, marketId: 41877720, price: "1" }],
    });

    const [first, second] = await Promise.all([
      fetchBulkApiMarketDataMap("voi-mainnet"),
      fetchBulkApiMarketDataMap("voi-mainnet"),
    ]);

    expect(getMarketDataByNetwork).toHaveBeenCalledTimes(1);
    expect(first.get("47139778:41877720")).toBeTruthy();
    expect(second.get("47139778:41877720")).toBeTruthy();
  });

  it("bypasses the warm Algorand bulk cache on refresh", async () => {
    getMarketDataByNetwork.mockResolvedValue({
      success: true,
      data: [{ appId: 3333688282, marketId: 3207744109, price: "1" }],
    });

    await fetchBulkApiMarketDataMap("algorand-mainnet");
    await fetchBulkApiMarketDataMap("algorand-mainnet");
    expect(getMarketDataByNetwork).toHaveBeenCalledTimes(1);

    await fetchBulkApiMarketDataMap("algorand-mainnet", { bypassCache: true });
    expect(getMarketDataByNetwork).toHaveBeenCalledTimes(2);
  });
});
