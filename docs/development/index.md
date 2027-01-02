# Development documentation

Deep dives for **frontend features and architecture** in this repository: pages, services, multi-network behavior, and integration patterns. Add new implementation-focused guides here (distinct from [PreFi deployment](../prefi/index.md) product math and from [contributor workflows](../workflows/index.md)).

| Document | Summary |
|----------|---------|
| [Pool & market topology](POOL_TOPOLOGY.md) | Live A–F (Algorand) / A–B (Voi) pool map from `src/config/index.ts`, Markets vs Pools visibility, and planned / forward-looking markets. |
| [Market page loading](MARKET_PAGE_LOADING.md) | How the Markets tab hydrates on Voi and Algorand: bulk API, Phase A/B paint, pause overlay, gap-fill, caches, and network differences. |
| [App endpoints](APP_ENDPOINTS.md) | HTTP origins and paths the SPA and local Vite proxies call: DorkFi facades, chain nodes, Haystack, Easy Start, governance, rewards, and NFT helpers. |
| [Analytics and Governance page flags](PAGE_FEATURE_FLAGS.md) | Independent SPA flags that hide `/analytics` and `/governance` by default; env configuration, rollback, and the rule that UI flags are not API authorization. |
| [Algorand Service](ALGORAND_SERVICE.md) | Centralized Algod/Indexer client management across Mainnet, Testnet, Local, and VOI Mainnet; network switching and wallet network IDs. |
| [Gas Station](GAS_STATION.md) | Gas Station page and `GasStationService`: minting network, ARC200, and ASA tokens across Voi/Algorand networks; UI, validation, and architecture. |
| [Haystack proxy](HAYSTACK_PROXY.md) | Keep `HAYSTACK_API_KEY` server-only; local Vite middleware vs beta/production standalone proxy; feature-flag and CORS checklist. |
| [xChain Accounts integration plan](../XCHAIN_ACCOUNTS_INTEGRATION_PLAN.md) | Planning EVM/xChain wallet support alongside native AVM wallets on Voi Mainnet and Algorand Mainnet; phases, preconditions, and QA matrix. |
