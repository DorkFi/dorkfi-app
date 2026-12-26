import { afterEach, describe, expect, it, vi } from "vitest";
import { isPoolsPageAvailable } from "@/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isPoolsPageAvailable", () => {
  it("shows Pools on Algorand and hides it on Voi", () => {
    expect(isPoolsPageAvailable("algorand-mainnet")).toBe(true);
    expect(isPoolsPageAvailable("algorand-testnet")).toBe(true);
    expect(isPoolsPageAvailable("voi-mainnet")).toBe(false);
  });

  it("hides Pools on every network when the feature flag is off", () => {
    vi.stubEnv("VITE_ENABLE_POOLS", "false");
    expect(isPoolsPageAvailable("algorand-mainnet")).toBe(false);
    expect(isPoolsPageAvailable("voi-mainnet")).toBe(false);
  });
});
