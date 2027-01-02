import { describe, expect, it } from "vitest";
import {
  compareOpenMarketsFirst,
  isMarketRowPaused,
  marketsPausedNotice,
  shouldShowMarketForPauseFilter,
} from "../marketsPausedDisplay";

describe("isMarketRowPaused", () => {
  it("treats a missing market or pause flag as open", () => {
    expect(isMarketRowPaused(null)).toBe(false);
    expect(isMarketRowPaused({})).toBe(false);
    expect(isMarketRowPaused({ marketInfo: { isPaused: false } })).toBe(false);
  });

  it("treats a truthy pause flag as paused", () => {
    expect(isMarketRowPaused({ marketInfo: { isPaused: true } })).toBe(true);
    expect(isMarketRowPaused({ marketInfo: { isPaused: 1 } })).toBe(true);
  });
});

describe("shouldShowMarketForPauseFilter", () => {
  it("hides paused markets when the toggle is off", () => {
    expect(
      shouldShowMarketForPauseFilter({ marketInfo: { isPaused: true } }, false)
    ).toBe(false);
    expect(
      shouldShowMarketForPauseFilter({ marketInfo: { isPaused: false } }, false)
    ).toBe(true);
  });

  it("shows paused markets when the toggle is on", () => {
    expect(
      shouldShowMarketForPauseFilter({ marketInfo: { isPaused: true } }, true)
    ).toBe(true);
    expect(
      shouldShowMarketForPauseFilter({ marketInfo: { isPaused: false } }, true)
    ).toBe(true);
  });
});

describe("marketsPausedNotice", () => {
  it("uses singular copy for one paused market", () => {
    expect(marketsPausedNotice(1)).toBe(
      "This market is paused. Supply, borrow, and mint stay unavailable until it resumes."
    );
  });

  it("uses plural copy when several markets are paused", () => {
    expect(marketsPausedNotice(4)).toBe(
      "These markets are paused. Supply, borrow, and mint stay unavailable until they resume."
    );
  });
});

describe("compareOpenMarketsFirst", () => {
  it("places an open market ahead of a paused market", () => {
    const open = { marketInfo: { isPaused: false } };
    const paused = { marketInfo: { isPaused: true } };
    expect(compareOpenMarketsFirst(open, paused)).toBeLessThan(0);
    expect(compareOpenMarketsFirst(paused, open)).toBeGreaterThan(0);
  });

  it("leaves markets with the same pause state in their existing order", () => {
    expect(
      compareOpenMarketsFirst(
        { marketInfo: { isPaused: false } },
        { marketInfo: { isPaused: false } }
      )
    ).toBe(0);
    expect(
      compareOpenMarketsFirst(
        { marketInfo: { isPaused: true } },
        { marketInfo: { isPaused: true } }
      )
    ).toBe(0);
  });
});
