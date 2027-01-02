/** True when a markets-table row has an on-chain paused flag. */
export function isMarketRowPaused(
  market:
    | {
        marketInfo?: { isPaused?: unknown } | null;
      }
    | null
    | undefined
): boolean {
  return Boolean(market?.marketInfo?.isPaused);
}

/** Include a row when paused markets are shown, or when the row is open. */
export function shouldShowMarketForPauseFilter(
  market:
    | {
        marketInfo?: { isPaused?: unknown } | null;
      }
    | null
    | undefined,
  showPausedMarkets: boolean
): boolean {
  return showPausedMarkets || !isMarketRowPaused(market);
}

export function marketsPausedNotice(pausedCount: number): string {
  if (pausedCount <= 1) {
    return "This market is paused. Supply, borrow, and mint stay unavailable until it resumes.";
  }
  return "These markets are paused. Supply, borrow, and mint stay unavailable until they resume.";
}

/** Open markets sort above paused ones. Returns 0 when both share the same pause state. */
export function compareOpenMarketsFirst(
  a: { marketInfo?: { isPaused?: unknown } | null } | null | undefined,
  b: { marketInfo?: { isPaused?: unknown } | null } | null | undefined
): number {
  const aPaused = isMarketRowPaused(a);
  const bPaused = isMarketRowPaused(b);
  if (aPaused === bPaused) return 0;
  return aPaused ? 1 : -1;
}

/** Mute metric cells while leaving the asset and action columns at full contrast. */
export const PAUSED_MARKET_METRICS_CLASS =
  "[&>td:nth-child(n+2):nth-last-child(n+2)]:opacity-55 [&>td:nth-child(n+2):nth-last-child(n+2)]:grayscale";

export const PAUSED_MARKET_FIGURES_CLASS = "opacity-55 grayscale";
