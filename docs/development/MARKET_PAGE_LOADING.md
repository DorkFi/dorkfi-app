# Market page loading (Voi and Algorand)

How the Markets tab hydrates rows on `voi-mainnet` and `algorand-mainnet`.

**Source of truth:** `src/hooks/useOnDemandMarketData.ts`, `src/services/lendingService.ts`, `src/services/dorkfiApiUrl.ts`, `src/config/index.ts`.  
When this doc and code disagree, **trust the code** and update this file.

Pool letters, app IDs, and Markets vs Pools visibility live in [Pool & market topology](POOL_TOPOLOGY.md). This page covers **load order, APIs, chain reads, and network differences**.

Enabled live networks: `voi-mainnet`, `algorand-mainnet` (`config.enabledNetworks`). Default network is `algorand-mainnet` unless a saved picker value exists (`NetworkProvider`).

---

## What the page is

| Surface | Route / mount | Loader |
|---------|----------------|--------|
| Markets tab | `/` and `/market` (`App.tsx` default `activeTab` is `"markets"`) | Lazy `MarketsTable` via `Index.tsx` |
| Admin | `/admin` | Same hook with `includeExcludedPools: true` |
| Portfolio | Separate hydrate (`portfolioMarketHydrate.ts`) | Reuses session snapshots from Markets |

`MarketsTable` calls `useOnDemandMarketData({ autoLoad: true, pageSize: 10, … })`. The hook hydrates **every visible config row** for the current network. Pagination, search, and A/B/D/G filters run **after** rows exist.

`loadVisibleMarkets` is returned by the hook and is not called from `MarketsTable`. Initial load is bulk hydrate, not per-page fetch.

While the lazy chunk loads, `LazyRouteFallback` shows skeletons. After mount, unloaded rows keep `isLoading` until Phase A (or gap-fill) finishes. The header shows `(Loading...)` when any **current page** row is still loading (`isLoadingVisible`).

Wallet balances are **not** part of this hydrate. They load on row hover, deposit/borrow open, or refresh, and are cached in `sessionStorage` under `dorkfi:walletBalances:{networkId}:{address}`.

---

## Shared pipeline

Both networks use the same stages. Differences are listed in [Voi vs Algorand](#voi-vs-algorand).

```
Index mount
  → prefetch Markets chunk + bulk GET for enabled networks
  → lazy MarketsTable
  → skeleton rows, overlaying a warm session snapshot (120s)
  → GET {network facade}/market-data/{networkId} (shared 60s cache)
  → Phase A: CPU build from bulk snapshot (API pause + oracle USD)
  → first table paint
  → background: Phase B Folks conversion
  → gap-fill any row missing from the bulk map
```

### 1. Token set

`getMarketsTableVisibleTokensWithDisplayInfo(currentNetwork)` builds the row list from `network.tokens`.

- Cache key: `marketRowCacheKey` → `{canonicalSymbol}-{poolId}-{contractId}` when both pool and contract exist.
- Algorand Pool C / E / F `LP_TMPOOL2_*` rows are omitted (`MARKETS_TABLE_EXCLUDED_POOL_IDS`). WAD borrow rows on those pools stay visible.
- Voi has no Markets-table pool exclusions. Live pools are A `47139778` and B `47139781`.

On network change the hook increments `marketsDataEpochRef` and rebuilds rows for the new network, overlaying that network’s session snapshot when one is still warm. In-flight work from the previous network is dropped when the epoch no longer matches.

### 2. Session snapshot (instant remount)

Before the bulk GET, `hydrateMarkets` may paint `sessionStorage`:

| Key | Scope |
|-----|--------|
| `dorkfi:marketsHydrate:table:{networkId}` | Markets / Portfolio visible rows |
| `dorkfi:marketsHydrate:all:{networkId}` | Admin (`includeExcludedPools`) |

TTL is 120 seconds, matching the in-memory row throttle. Only `isLoaded` rows without `error` are stored. `pickMarketsDataForKeys` drops Admin TMPOOL2 rows if they ever land in the Markets bucket. Token-row init overlays a warm snapshot so remounts and network switches can paint before hydrate starts.

Session rows on both Voi and Algorand paint with the cached `paused` bit from the last `/market-data` hydrate.

### 3. Bulk API

`fetchBulkApiMarketDataMap(networkId)` calls `dorkfiAPIService.getMarketDataByNetwork`:

```
GET {origin}/market-data/{networkId}
```

| Network | Env | Default origin |
|---------|-----|----------------|
| Algorand | `VITE_DORKFI_API_URL` | `https://dorkfi.algorand.api.nautilus.sh` |
| Voi | `VITE_DORKFI_VOI_API_URL` | `https://dorkfi.voi.api.nautilus.sh` |

Production defaults are committed in `.env.production`. Each origin is network-only: Voi rows are not read from the Algorand facade. Unscoped helpers (`getAllMarketData`) fan out to both origins and merge; the Markets tab always uses the **current network** path.

Lookup key is `appId:marketId` (`marketDataLookupKey`). A failed or empty bulk response logs a warning and leaves every row for gap-fill.

`fetchBulkApiMarketDataMap` dedupes concurrent callers and keeps a successful map warm for 60s (`bulkMarketData:{networkId}`). Markets, Portfolio, and Analytics share that cache. Refresh (`bypassCache`) invalidates it and GETs again. `Index` prefetches both enabled networks on mount.

Each bulk row may include facade overlay fields: `paused`, `pauseSource`, `pauseUpdatedAt`, `oracleUsdPerToken`, `oraclePriceRaw`, `oraclePriceTimestampSec`, `oracleKey`, `priceSource`. The SPA trusts `paused` and `oracleUsdPerToken` even when the source is `"stored"`.

### 4. Phase A — first paint

For each visible token:

1. Skip if the row is already fresh (`lastFetched` within throttle, default **120s**), unless Refresh bypasses cache.
2. Resolve `marketId` from `underlyingContractId` / `underlyingAssetId` / `originalContractId` and `poolId` from config.
3. Look up the bulk row. Missing rows go to gap-fill.
4. `buildMarketInfoFromRawMarketDataSync` — deposits, borrows, utilization, APY, API `paused`, and API `oracleUsdPerToken` when present. No oracle RPC.
5. Pause for paint: `resolveMarketsPaintPauseInfos` (API `paused` on Voi and Algorand).
6. `buildOnDemandRow(..., { deferExtras: true })` — Folks conversion only if the mint-ratio cache is already warm. Algorand hydrate also prefetches Folks mint ratios in parallel with the bulk GET.

Phase A writes `marketsData`, the session snapshot, and clears those rows from `loadingMarkets`. The table can render supply/borrow/APY from the snapshot.

Voi Pool B (`47139781`) uses a **200 bps** base borrow rate in APY math instead of the snapshot `borrowRate`.

### 5. Phase B — background refine

After Phase A paint, for each Phase A row, concurrency **6** (`MARKET_FETCH_CONCURRENCY`):

1. Rebuild `MarketInfo` from the same bulk row (`{ applyOracle: false }`).
2. Keep the current pause bit from Phase A.
3. `buildOnDemandRow` with Folks conversion enabled.
4. Collect refined rows and flush state + session cache about every 50ms.

Oracle USD is already on the bulk row when the facade overlay succeeded. Markets does not simulate `get_price_with_timestamp` after paint. If API USD is missing, the snapshot `price` stays.

| Network | Price oracle app (facade) |
|---------|---------------------------|
| Voi | `47138069` |
| Algorand | `3333688500` |

### 6. Gap-fill

Rows absent from the bulk map (or that fail Phase A build) load with `fetchMarketInfo(poolId, marketId, network, source)`:

| Trigger | `source` | Behavior |
|---------|----------|----------|
| Normal hydrate / gap-fill | `"api"` | `GET /market-data/{network}/{poolId}/{marketId}`; on miss or unusable payload, chain `get_market` |
| Refresh (`loadAllMarkets(true)`) | bulk GET + `"api"` gap-fill | Re-GET `/market-data/{network}`; missing rows use per-market API |
| Market detail modal | `"contract"` via `loadMarketDataWithBypass` | Fresh chain read |

API-sourced `fetchMarketInfo` uses the facade `paused` bit and does not overlay a client `get_market` pause read. Gap-fill uses the same concurrency cap of 6 and runs in the background so missing bulk rows do not hold hydrate open.

A failed refresh keeps a previous good row (`marketRowAfterFailedLoad`) instead of replacing it with an error.

### 7. After hydrate (display only)

These do not block first paint:

- **Rewards bonus APR:** `useRewardsAprBonusMap` fetches `targetAprAdjustedToSupplyPercent` per rewards origin (24h React Query cache) and `MarketsTable` merges it onto rows.
- **Algorand live intrinsic APY:** Tinyman tALGO, xALGO, and Folks deposit/borrow hooks run only when `currentNetwork === "algorand-mainnet"`. Results patch `intrinsicSupplyApyPercent` / `intrinsicBorrowApyPercent`.
- **Pause sort:** default sort puts open markets first (`compareOpenMarketsFirst`), then USD size.

Refresh (`handleRefresh`) calls `loadAllMarkets(true)`, which skips the 120s throttle and session paint, re-GETs the facade, and gap-fills from per-market `/market-data`.

---

## Pause flag

Markets, Portfolio, and Analytics hydrate trust the `/market-data` `paused` bit. The facade overlays live pool `get_market` index 0 when that read succeeds (`pauseSource: "chain"`), otherwise it keeps the stored bit (`pauseSource: "stored"`).

| Moment | Voi and Algorand |
|--------|------------------|
| Session remount | Paint cached `paused` |
| Phase A first paint | API `paused` (`shouldDeferOnchainPauseUntilAfterMarketsPaint`) |
| After Phase A | No client pause overlay |

`VITE_USE_ONCHAIN_PAUSE_FLAG` still exists for remaining chain helpers. Table hydrate does not fan out `get_market` pause reads.

---

## Voi vs Algorand

| Concern | Voi (`voi-mainnet`) | Algorand (`algorand-mainnet`) |
|---------|---------------------|-------------------------------|
| Wallet / algod id | `voimain` · `https://mainnet-api.voi.nodely.dev` | `mainnet` · `https://mainnet-api.4160.nodely.dev` |
| Market-data origin | `VITE_DORKFI_VOI_API_URL` | `VITE_DORKFI_API_URL` |
| Bulk path | `/market-data/voi-mainnet` | `/market-data/algorand-mainnet` |
| Live pools on Markets | A, B | A, B, D, G (G only when nToken id is numeric) |
| Hidden from Markets | — | C / E / F LP markets (WAD borrow stays) |
| Pool filter tabs | A, B | A, B, D, and G when configured |
| Folks fAsset → underlying display | No | Yes, Algorand Folks adapters; Phase A uses cache only |
| Live intrinsic APY hooks | Off | On (Tinyman, xALGO, Folks) |
| BTC oracle fallback | No | Facade Pool A feed; SPA does not simulate |
| Pools tab / `/pools` | Hidden | Shown when `enablePools` is on |
| Price oracle | `47138069` | `3333688500` |

Both chains are AVM (`isAlgorandCompatibleNetwork`). Reads use `algorandService.initializeClientsForReads` with the network’s `walletNetworkId`.

---

## Caches and TTLs

| Cache | TTL | Role |
|-------|-----|------|
| In-memory row `lastFetched` | 120s | Skip rehydrate when every visible row is fresh |
| Session markets hydrate | 120s | Remount / network-switch paint before bulk GET returns |
| Bulk `/market-data` map | 60s | Shared in-flight + warm cache across Markets, Portfolio, Analytics |
| On-chain pause | 30s | Remaining chain helpers only; Markets hydrate uses API `paused` |
| Oracle USD | 60s | Remaining chain helpers only; Markets hydrate uses API `oracleUsdPerToken` |
| Folks mint ratio | 60s | Algorand underlying display amounts |
| Rewards APR / Tinyman / Folks live APY | 24h | Display extras after rows exist |
| Wallet balances (Markets) | Session | Hover / modal, not table hydrate |

---

## Failure modes

| Failure | Markets behavior |
|---------|------------------|
| Bulk GET throws or `success` is false | Warning; every row gap-fills via per-market API, then chain |
| Bulk row missing for a config token | That row gap-fills |
| Per-market API miss | Chain `get_market` |
| API snapshot cannot build `MarketInfo` | Chain fallback inside `fetchMarketInfo` |
| Chain read fails on gap-fill | Row error, unless a previous good row is kept |
| API oracle USD missing or `0` | Snapshot `price` stays |
| API pause overlay miss | Facade `paused` bit stays (`pauseSource: "stored"`) |
| Network switch mid-hydrate | Epoch bump; stale writes ignored |
| Session quota / private mode | Snapshot skipped; hydrate continues |

---

## File map

| Concern | Location |
|---------|----------|
| Markets mount / prefetch | `src/App.tsx`, `src/pages/Index.tsx`, `src/utils/prefetchMarketsPage.ts`, `src/components/MarketsTable.tsx` |
| Hydrate, Phase A/B, gap-fill, session cache | `src/hooks/useOnDemandMarketData.ts` |
| Bulk GET cache | `fetchBulkApiMarketDataMap` in `src/services/lendingService.ts` |
| First-paint pause | `shouldDeferOnchainPauseUntilAfterMarketsPaint`, `resolveMarketsPaintPauseInfos` |
| Bulk map, `MarketInfo` build, API pause/oracle overlay, `fetchMarketInfo` | `src/services/lendingService.ts` |
| Network API origins | `src/services/dorkfiApiUrl.ts`, `src/services/dorkfiAPIService.ts` |
| Pause kill-switch | `src/utils/onchainPauseFlag.ts` |
| Visible tokens / pool exclusions | `src/config/index.ts` (`getMarketsTableVisibleTokensWithDisplayInfo`) |
| Algod clients | `src/services/algorandService.ts` |
| Pause paint tests | `src/hooks/__tests__/resolveMarketsPaintPauseInfos.test.ts` |

---

## How to update this document

1. Change hydrate, API routing, pause, or oracle behavior in the files above.
2. Update the matching stage, table, or TTL here.
3. Keep pool IDs and token lists in [Pool & market topology](POOL_TOPOLOGY.md); do not duplicate those tables.
