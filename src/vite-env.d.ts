/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional host for bonus rewards app URLs (default `rewards.nautilus.sh`). Host only, no `https://`. */
  readonly VITE_REWARDS_PROVIDER_HOST?: string;
  /** WalletConnect Cloud project id for RainbowKit (xChain / EVM). Falls back in code if unset. */
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
  /** Paid-workflow gateway origin: absolute `https://…` only (no `/api` Vite proxy path). */
  readonly VITE_PAID_WORKFLOW_GATEWAY_URL?: string;
  /** Optional Bearer token for gateway `Authorization` when required. */
  readonly VITE_PAID_WORKFLOW_GATEWAY_API_KEY?: string;
  /** NFT claim-agent base URL: absolute `https://…/claim` (defaults to Railway production if unset/invalid). */
  readonly VITE_NFT_CLAIM_AGENT_BASE?: string;
  /** Optional 58-char relayer for `GET …/claim/:addr/unsigned?relayer=`; defaults to the beneficiary address. */
  readonly VITE_NFT_CLAIM_RELAYER_ADDRESS?: string;
  /** Optional API key for `POST …/claim/batch/unsigned` (Bearer + x-api-key). Without it, batch uses parallel GETs. */
  readonly VITE_NFT_CLAIM_AGENT_API_KEY?: string;
  /** Optional absolute URL for “claim manually” in the NFT rewards modal (defaults to docs). */
  readonly VITE_NFT_CLAIM_MANUAL_URL?: string;
  /** `claimlayer-paid-claimall` JSON `targetChain` (default `voi:mainnet`). Execute body includes `algorandAddress` + `address` (AVM beneficiary). */
  readonly VITE_CLAIMLAYER_TARGET_CHAIN?: string;
  /** When `false` or `0`, NFT holder pay-agent on Base shows maintenance UI instead of WalletConnect. */
  readonly VITE_ENABLE_AGENT_CLAIM?: string;
  /** When `true` or `1`, skip NFT holder eligibility checks before pay-agent (dev/staging only). */
  readonly VITE_BYPASS_AGENT_CLAIM_ELIGIBILITY?: string;
  /** When `false` or `0`, hide the Liquidity Pools page. */
  readonly VITE_ENABLE_POOLS?: string;
  /**
   * When `true` or `1`, show the Analytics page and nav tab.
   * Default off. UI visibility only; analytics APIs keep their own authorization.
   */
  readonly VITE_ENABLE_ANALYTICS?: string;
  /**
   * When `true` or `1`, show the Governance page and nav tab.
   * Default off. UI visibility only; governance contracts and APIs keep their own authorization.
   */
  readonly VITE_ENABLE_GOVERNANCE?: string;
  /** When `true` or `1`, show Deposit / Withdraw LP actions on pool cards (Supply / Withdraw always shown). */
  readonly VITE_ENABLE_POOL_DEPOSIT_WITHDRAW?: string;
  /**
   * When `true` or `1`, enable cross-asset repay via Haystack (Algorand mainnet).
   * Defaults on in Vite DEV; off in production builds unless set (safe beta dark-ship).
   */
  readonly VITE_ENABLE_CROSS_ASSET_REPAY?: string;
  /**
   * Absolute origin of the Haystack key proxy (no trailing slash).
   * Dev default is `/api/haystack` (Vite middleware). Production builds fall
   * back to the baked Railway proxy. Never put HAYSTACK_API_KEY in VITE_*.
   */
  readonly VITE_HAYSTACK_PROXY_URL?: string;
  /** Absolute origin of the repay/X share server (Railway). Dev defaults to `/api/x-share`. */
  readonly VITE_X_SHARE_API_BASE?: string;
  /** Local share-server target for the Vite `/api/x-share` proxy (default `http://127.0.0.1:8788`). */
  readonly VITE_X_SHARE_LOCAL_TARGET?: string;
  /** Privy app id for Easy Start email / social onboarding. */
  readonly VITE_PRIVY_APP_ID?: string;
  /** When `true` or `1`, show Get Started (Privy) alongside Connect Wallet. */
  readonly VITE_ENABLE_PRIVY_ONBOARDING?: string;
  /**
   * When `true` or `1`, show Algorand A market (Prime) ALGO bonus rewards.
   * Default off. Excess must still be at least 30,000 ALGO.
   */
  readonly VITE_ENABLE_ALGORAND_A_MARKET_REWARDS?: string;
  /**
   * When `true` or `1`, show Voi B-market WAD bonus rewards. Default off.
   */
  readonly VITE_ENABLE_VOI_WAD_REWARDS?: string;
  /**
   * Read market pause from chain `get_market`. Default on.
   * Set `false` or `0` to keep the market-data API pause bit.
   */
  readonly VITE_USE_ONCHAIN_PAUSE_FLAG?: string;
  /** Extra Privy allowed origins (comma-separated). Also add them in the Privy dashboard. */
  readonly VITE_PRIVY_ALLOWED_ORIGINS?: string;
  /** MoonPay publishable key (`pk_test_…` / `pk_live_…`) for Easy Start sell widget. */
  readonly VITE_MOONPAY_API_KEY?: string;
  /** Optional origin for off-ramp API (default `/api/offramp` via Vite plugin). */
  readonly VITE_OFFRAMP_API_BASE?: string;
  /** Redirect URL after Coinbase Offramp widget (must be allowlisted in CDP). */
  readonly VITE_OFFRAMP_REDIRECT_URL?: string;
  /** Optional origin for XO Swap proxy (default `/api/xo-swap` via Vite plugin). */
  readonly VITE_XO_SWAP_API_BASE?: string;
  /** Optional origin for Easy Start sponsor API (default `/api/easy-start`). */
  readonly VITE_EASY_START_API_BASE?: string;
  /**
   * Algorand DorkFi API origin. Default `https://dorkfi.algorand.api.nautilus.sh`.
   * Set to `https://dorkfi-api.nautilus.sh` to send Algorand traffic back to Express.
   */
  readonly VITE_DORKFI_API_URL?: string;
  /**
   * Voi DorkFi API origin (`dorkfiapi`). Default `https://dorkfi.voi.api.nautilus.sh`.
   * Set to the Express origin to send Voi traffic back to Express.
   */
  readonly VITE_DORKFI_VOI_API_URL?: string;
}
