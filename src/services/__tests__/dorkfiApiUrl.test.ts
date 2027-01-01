import { describe, expect, it } from "vitest";
import {
  DORKFI_EXPRESS_API_DEFAULT_ORIGIN,
  DORKFI_VOI_API_DEFAULT_ORIGIN,
  dorkfiApiBaseUrl,
  dorkfiExpressApiBaseUrl,
  dorkfiVoiApiBaseUrl,
  isVoiDorkfiNetwork,
} from "../dorkfiApiUrl";

describe("dorkfiApiUrl", () => {
  it("defaults to Express and the Voi facade", () => {
    expect(dorkfiExpressApiBaseUrl("")).toBe(DORKFI_EXPRESS_API_DEFAULT_ORIGIN);
    expect(dorkfiVoiApiBaseUrl(undefined)).toBe(DORKFI_VOI_API_DEFAULT_ORIGIN);
  });

  it("strips trailing slashes from overrides", () => {
    expect(dorkfiExpressApiBaseUrl("https://express.example/")).toBe(
      "https://express.example"
    );
    expect(dorkfiVoiApiBaseUrl("http://127.0.0.1:8104/")).toBe(
      "http://127.0.0.1:8104"
    );
  });

  it("routes voi-mainnet to the Voi origin", () => {
    expect(isVoiDorkfiNetwork("voi-mainnet")).toBe(true);
    expect(isVoiDorkfiNetwork("algorand-mainnet")).toBe(false);
    expect(dorkfiApiBaseUrl("voi-mainnet")).toBe(dorkfiVoiApiBaseUrl());
    expect(dorkfiApiBaseUrl("algorand-mainnet")).toBe(dorkfiExpressApiBaseUrl());
    expect(dorkfiApiBaseUrl()).toBe(dorkfiExpressApiBaseUrl());
  });
});
