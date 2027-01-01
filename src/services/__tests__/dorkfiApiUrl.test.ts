import { describe, expect, it } from "vitest";
import {
  DORKFI_ALGORAND_API_DEFAULT_ORIGIN,
  DORKFI_VOI_API_DEFAULT_ORIGIN,
  dorkfiApiBaseUrl,
  dorkfiAlgorandApiBaseUrl,
  dorkfiVoiApiBaseUrl,
  isVoiDorkfiNetwork,
} from "../dorkfiApiUrl";

describe("dorkfiApiUrl", () => {
  it("defaults to the Algorand and Voi facades", () => {
    expect(dorkfiAlgorandApiBaseUrl("")).toBe(DORKFI_ALGORAND_API_DEFAULT_ORIGIN);
    expect(dorkfiVoiApiBaseUrl(undefined)).toBe(DORKFI_VOI_API_DEFAULT_ORIGIN);
  });

  it("strips trailing slashes from overrides", () => {
    expect(dorkfiAlgorandApiBaseUrl("https://algorand.example/")).toBe(
      "https://algorand.example"
    );
    expect(dorkfiVoiApiBaseUrl("http://127.0.0.1:8104/")).toBe(
      "http://127.0.0.1:8104"
    );
  });

  it("routes voi-mainnet to the Voi origin", () => {
    expect(isVoiDorkfiNetwork("voi-mainnet")).toBe(true);
    expect(isVoiDorkfiNetwork("algorand-mainnet")).toBe(false);
    expect(dorkfiApiBaseUrl("voi-mainnet")).toBe(dorkfiVoiApiBaseUrl());
    expect(dorkfiApiBaseUrl("algorand-mainnet")).toBe(dorkfiAlgorandApiBaseUrl());
    expect(dorkfiApiBaseUrl()).toBe(dorkfiAlgorandApiBaseUrl());
  });
});
