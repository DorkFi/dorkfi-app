import { afterEach, describe, expect, it, vi } from "vitest";
import { getConfig, isFeatureEnabled } from "@/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("analytics and governance page flags", () => {
  it("defaults both pages off", () => {
    expect(isFeatureEnabled("enableAnalytics")).toBe(false);
    expect(isFeatureEnabled("enableGovernance")).toBe(false);
    expect(getConfig().features.enableAnalytics).toBe(false);
    expect(getConfig().features.enableGovernance).toBe(false);
  });

  it("enables analytics without enabling governance", () => {
    vi.stubEnv("VITE_ENABLE_ANALYTICS", "true");
    expect(isFeatureEnabled("enableAnalytics")).toBe(true);
    expect(isFeatureEnabled("enableGovernance")).toBe(false);
  });

  it("enables governance without enabling analytics", () => {
    vi.stubEnv("VITE_ENABLE_GOVERNANCE", "1");
    expect(isFeatureEnabled("enableAnalytics")).toBe(false);
    expect(isFeatureEnabled("enableGovernance")).toBe(true);
  });

  it("keeps a page off unless the flag is explicitly true or 1", () => {
    vi.stubEnv("VITE_ENABLE_ANALYTICS", "false");
    vi.stubEnv("VITE_ENABLE_GOVERNANCE", "0");
    expect(isFeatureEnabled("enableAnalytics")).toBe(false);
    expect(isFeatureEnabled("enableGovernance")).toBe(false);
  });
});
