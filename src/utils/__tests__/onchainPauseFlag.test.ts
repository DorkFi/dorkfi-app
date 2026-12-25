import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isOnchainPauseFlagEnabled,
  resolveMarketPausedFlag,
} from "../onchainPauseFlag";

describe("isOnchainPauseFlagEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults on when unset", () => {
    expect(isOnchainPauseFlagEnabled(undefined)).toBe(true);
    expect(isOnchainPauseFlagEnabled("")).toBe(true);
  });

  it("stays on when explicitly enabled", () => {
    expect(isOnchainPauseFlagEnabled("true")).toBe(true);
    expect(isOnchainPauseFlagEnabled("1")).toBe(true);
  });

  it("turns off only for false or 0", () => {
    expect(isOnchainPauseFlagEnabled("false")).toBe(false);
    expect(isOnchainPauseFlagEnabled("0")).toBe(false);
  });
});

describe("resolveMarketPausedFlag", () => {
  it("uses the chain pause bit when the on-chain source is on", () => {
    expect(
      resolveMarketPausedFlag({
        apiPaused: false,
        chainPaused: true,
        useOnchain: true,
      })
    ).toBe(true);
    expect(
      resolveMarketPausedFlag({
        apiPaused: true,
        chainPaused: false,
        useOnchain: true,
      })
    ).toBe(false);
  });

  it("keeps the API pause bit when the on-chain source is off", () => {
    expect(
      resolveMarketPausedFlag({
        apiPaused: false,
        chainPaused: true,
        useOnchain: false,
      })
    ).toBe(false);
  });

  it("falls back to the API pause bit when the chain read failed", () => {
    expect(
      resolveMarketPausedFlag({
        apiPaused: true,
        chainPaused: null,
        useOnchain: true,
      })
    ).toBe(true);
  });
});
