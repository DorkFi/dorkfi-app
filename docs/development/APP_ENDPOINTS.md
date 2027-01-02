# Endpoints used by the app

HTTP origins and paths the DorkFi SPA (and its local Vite proxies) call. This is a client inventory, not a server API spec.

**Source of truth:** `src/services/dorkfiApiUrl.ts`, `src/services/dorkfiAPIService.ts`, `src/utils/transactionUtils.ts`, `vite.config.ts`, and the service files named below.  
When this doc and code disagree, **trust the code** and update this file.

Algorand and Voi DorkFi reads use separate facades. Unscoped helpers fan out to both origins and merge. A network-scoped call goes only to that network’s origin.

---

## DorkFi facades

| Network | Env | Default origin |
|---------|-----|----------------|
| Algorand | `VITE_DORKFI_API_URL` | `https://dorkfi.algorand.api.nautilus.sh` |
| Voi | `VITE_DORKFI_VOI_API_URL` | `https://dorkfi.voi.api.nautilus.sh` |

Kill-switch: point either env at Express (`https://dorkfi-api.nautilus.sh`). Local defaults in `.env.example`: Algorand `http://127.0.0.1:8106`, Voi `http://127.0.0.1:8104`.

`{network}` is `algorand-mainnet` or `voi-mainnet`. `{origin}` is the facade for that network.

### Used by Markets, Portfolio, Admin, Analytics

| Method | Path | Used for |
|--------|------|----------|
| `GET` | `{origin}/market-data/{network}` | Bulk Markets / Portfolio / Analytics hydrate. Shared 60s cache. |
| `GET` | `{origin}/market-data/{network}/{appId}/{marketId}` | Single-market gap-fill when the bulk map misses a row. |
| `POST` | `{origin}/market-data/{network}/{appId}/{marketId}` | Refresh one market from chain after deposit, borrow, repay, withdraw, or Admin inspect. |
| `GET` | `{origin}/market-data` | Admin: fan-out both networks (`getAllMarketData`). |
| `GET` | Algorand `{origin}/users/{address}` and Voi `{origin}/users/{address}` | Portfolio positions. Both origins are queried and merged. |
| `POST` | `{origin}/user-data/user/{address}/{network}/{appId}/{marketId}` | Refresh one user-market snapshot after a lending txn. |
| `POST` | `{origin}/user-health/{network}/{appId}/{address}` | Refresh health factor after a lending txn. |
| `GET` | `{origin}/user-health/{network}` | Analytics health-factor chart (`getAllUserHealth` fans out both networks). |
| `POST` | `{origin}/transaction-metadata/{txId}?network={network}` | After confirmation, ask the facade to index the txn immediately. See [Transaction metadata](../TRANSACTION_METADATA.md). |
| `POST` | `{origin}/user-profile` | Notify profile update, or set avatar (`address`, `avatar`, `avatarDorkfi`, `network`). |
| `GET` | Algorand `{origin}/user-profile/{address}` and Voi `{origin}/user-profile/{address}` | Cached avatar URL. Both origins are queried and merged. |

### Analytics (`VITE_ENABLE_ANALYTICS`)

Unscoped analytics calls fan out to both facades. Optional `network`, `startTime`, `endTime`, `period`, and `limit` query params are appended when the caller sets them.

| Method | Path |
|--------|------|
| `GET` | `{origin}/analytics/tvl` |
| `GET` | `{origin}/analytics/tvl-growth` |
| `GET` | `{origin}/analytics/borrowed` |
| `GET` | `{origin}/analytics/borrowed-growth` |
| `GET` | `{origin}/analytics/wad-circulation` |
| `GET` | `{origin}/analytics/wad-supply-growth` |
| `GET` | `{origin}/analytics/active-wallets` |
| `GET` | `{origin}/analytics/active-wallets-growth` |
| `GET` | `{origin}/analytics/deposits` |
| `GET` | `{origin}/analytics/withdrawals` |
| `GET` | `{origin}/analytics/borrows` |
| `GET` | `{origin}/analytics/repays` |

Analytics and Governance page flags hide the UI only. They are not API authorization. See [Page feature flags](PAGE_FEATURE_FLAGS.md).

### Defined on `dorkfiAPIService` but not called by current UI

These methods still exist on the client. Prefer the **Used** table above when tracing live traffic.

| Method | Path |
|--------|------|
| `GET` | Algorand `{origin}/` and `{origin}/health/detailed` |
| `GET` | `{origin}/lending-pool/global-state` |
| `GET` | `{origin}/markets`, `/markets/{network}`, `/markets/{network}/{appId}`, `/markets/{network}/{appId}/{marketId}` |
| `GET` | `{origin}/market-data/{network}/{appId}` |
| `GET` | `{origin}/users`, `/users/network/{network}` |
| `GET` | `{origin}/user-health/user/{address}`, `/user-health/{network}/{appId}`, `/user-health/{network}/{appId}/{address}` |
| `GET` | `{origin}/analytics/health-factor-distribution` |
| `GET` | `{origin}/analytics/user-activity` |

---

## Chain nodes

Configured in `src/config/index.ts` and `src/services/algorandService.ts`. The SPA talks to algod / indexer through `algosdk`, not the DorkFi facade.

| Network | Algod | Indexer |
|---------|-------|---------|
| Voi mainnet | `https://mainnet-api.voi.nodely.dev` | `https://mainnet-idx.voi.nodely.dev` |
| Algorand mainnet | `https://mainnet-api.4160.nodely.dev` | `https://mainnet-idx.4160.nodely.dev` |
| Algorand testnet | `https://testnet-api.algonode.cloud` | `https://testnet-idx.algonode.cloud` |

EVM RPC defaults (Easy Start / xChain): Base `https://mainnet.base.org`, Base Sepolia `https://sepolia.base.org`. Ethereum defaults in config use Alchemy demo URLs.

Wallet balances, `get_market` pause reads (when `VITE_USE_ONCHAIN_PAUSE_FLAG` is on), and txn submit/confirm use these nodes.

---

## Local Vite proxies and app backends

Dev server: `http://localhost:8080`. Production static hosting cannot serve these `/api/*` paths; each client falls back to a baked or env origin.

| Browser path | Upstream / handler | Purpose |
|--------------|--------------------|---------|
| `/api/haystack/api/fetchQuote` | `https://hayrouter.txnlab.dev` (Vite plugin injects `HAYSTACK_API_KEY`) | Cross-asset repay quotes |
| `/api/haystack/api/fetchExecuteSwapTxns` | same | Build Haystack swap txns |
| `/api/orca/*` | `https://orca-api.nautilus.sh/api/*` | Optional Orca proxy |
| `/api/local/*` | `VITE_GOVERNANCE_LOCAL_TARGET` (default `http://127.0.0.1:8787`) | Local governance node |
| `/api/railway/*` | `https://dorkfi-governance-node-production.up.railway.app` | Production governance node |
| `/api/ngrok/*` | `VITE_GOVERNANCE_NGROK_TARGET` | Tunneled governance node |
| `/api/x-share/*` | `VITE_X_SHARE_LOCAL_TARGET` (default `http://127.0.0.1:8788`) | Share-card server in dev |
| `/api/offramp/*` | `plugins/offrampApiPlugin.ts` | Coinbase / MoonPay Easy Start |
| `/api/xo-swap/*` | `plugins/xoSwapApiPlugin.ts` | Easy Start USDC move |
| `/api/easy-start/*` | `plugins/sponsorApiPlugin.ts` | Gas sponsor drips |

Haystack production default proxy: `VITE_HAYSTACK_PROXY_URL`, else the baked Railway origin. See [Haystack proxy](HAYSTACK_PROXY.md).

### Easy Start plugin paths

| Method | Path |
|--------|------|
| `GET` | `/api/offramp/health` |
| `POST` | `/api/offramp/coinbase/session` |
| `GET` | `/api/offramp/coinbase/status/{partnerUserRef}` |
| `POST` | `/api/offramp/moonpay/sign` |
| `GET` | `/api/xo-swap/health` |
| `GET` | `/api/xo-swap/pair/{pairId}/rates` |
| `GET` | `/api/xo-swap/pair/{pairId}/quotes` |
| `POST` | `/api/xo-swap/orders` |
| `POST` | `/api/xo-swap/orders/float` |
| `GET` | `/api/xo-swap/orders/{orderId}` |
| `PATCH` | `/api/xo-swap/orders/{orderId}` |
| `POST` | `/api/easy-start/sponsor` |

### Share cards

Dev: `/api/x-share`. Prod default: `https://dorkfi-app-repay-share-production.up.railway.app` (`VITE_X_SHARE_API_BASE`).

| Method | Path |
|--------|------|
| `GET` | `{shareOrigin}/health` |
| `POST` | `{shareOrigin}/share/repay-confirmation/link` |
| `POST` | `{shareOrigin}/share/borrow-confirmation/link` |
| `POST` | `{shareOrigin}/share/profile-update/link` |

See [Repay share API](../repay/REPAY_SHARE_API.md).

---

## Governance (`VITE_ENABLE_GOVERNANCE`)

Base: `VITE_GOVERNANCE_API_BASE`, or `https://dorkfi-governance-node-production.up.railway.app`. Dev can point the env at `/api/railway`, `/api/local`, or `/api/ngrok`.

| Method | Path |
|--------|------|
| `GET` | `{govOrigin}/health` |
| `GET` | `{govOrigin}/proposals` |
| `GET` | `{govOrigin}/proposals/{id}` |
| `GET` | `{govOrigin}/proposals/{id}/votes` |

Details: [Governance API integration](../governance/GOVERNANCE_API_INTEGRATION.md).

---

## Rewards, names, NFTs, Tinyman

| Method | Endpoint | Used for |
|--------|----------|----------|
| `GET` | `https://{instance}.rewards.nautilus.sh/api/reward-apr-stats` | Markets bonus supply APR. Host override: `VITE_REWARDS_PROVIDER_HOST`. |
| `GET` | `https://api.envoi.sh/api/name/{address}` | Reverse .voi lookup |
| `GET` | `https://api.envoi.sh/api/address/{name}` | Resolve .voi name |
| `GET` | `https://api.envoi.sh/api/token/{tokenId}` | enVoi token metadata |
| `GET` | `https://api.envoi.sh/api/search?pattern=` | Name search |
| `GET` | `https://api.nf.domains/nfd/{lookup}` | NFD resolve for NFT bridge destination |
| `GET` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/nft-indexer/v1/tokens` | Voi NFT holdings |
| `GET` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/arc200/tokens` | Mimir ARC200 token list |
| `GET` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/prices/current` | Mimir spot price |
| `POST` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/swap/simulate` | Mimir swap simulate |
| `GET` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/prices/ohlc` | Mimir OHLC |
| `GET` | `https://voi-mainnet-mimirapi.nftnavigator.xyz/prices/history` | Mimir price history |
| `GET` | `https://mainnet.analytics.tinyman.org/api/v1/pools` | Tinyman pool analytics (Pools page) |
| `GET` | `https://mainnet.analytics.tinyman.org/api/v1/staking/pool-programs` | Tinyman farm programs |
| `GET` | `https://mainnet.analytics.tinyman.org/api/v1/liquid-staking/statistics/` | tALGO liquid-staking stats |
| `GET` | `https://t2mirm6n2ivqbd7dwnby3gxaaa0naxxx.lambda-url.eu-central-1.on.aws/` | xALGO governance APR |

NFT claim agent default: `https://claim-agent-production.up.railway.app/claim` (`VITE_NFT_CLAIM_AGENT_BASE`).

| Method | Path |
|--------|------|
| `GET` | `{claimBase}/{address}/unsigned?relayer=&maxSlots=` |
| `POST` | `{claimBase}/batch/unsigned` (when `VITE_NFT_CLAIM_AGENT_API_KEY` is set) |

Paid claim-all (optional): `POST {VITE_PAID_WORKFLOW_GATEWAY_URL}/workflows/claimlayer-paid-claimall/execute` (x402 on HTTP 402).

---

## Related docs

- [Market page loading](MARKET_PAGE_LOADING.md) — Markets hydrate order and facade overlay fields
- [Transaction metadata](../TRANSACTION_METADATA.md) — `POST /transaction-metadata/:txId`
- [Haystack proxy](HAYSTACK_PROXY.md) — quote / execute proxy and key handling
- [Algorand Service](ALGORAND_SERVICE.md) — algod / indexer client selection
