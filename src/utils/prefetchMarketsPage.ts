import { getEnabledNetworks, type NetworkId } from "@/config";
import { prefetchBulkApiMarketDataMap } from "@/services/lendingService";

/** Start the Markets chunk and bulk market-data GETs before the table mounts. */
export function prefetchMarketsPage(networkId?: NetworkId): void {
  void import("@/components/MarketsTable");
  const networks = networkId ? [networkId] : getEnabledNetworks();
  for (const nid of networks) {
    prefetchBulkApiMarketDataMap(nid);
  }
}
