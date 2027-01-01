import { describe, expect, it } from "vitest";
import {
  buildMarketInfoFromRawMarketData,
  buildMarketInfoFromRawMarketDataSync,
  type MarketData,
} from "@/services/lendingService";
import { marketInfoFormattedPriceFromUsdPerToken } from "@/utils/assetDecimals";

function voiVoiMarket(overrides: Partial<MarketData> = {}): MarketData {
  return {
    appId: "47139778",
    network: "voi-mainnet",
    marketId: "41877720",
    paused: false,
    maxTotalDeposits: "225000000000000",
    maxTotalBorrows: "33000000000000",
    liquidationBonus: "1000",
    collateralFactor: "8000",
    liquidationThreshold: "9000",
    reserveFactor: "1250",
    borrowRate: "400",
    slope: "3500",
    totalScaledDeposits: "221420180555056",
    totalScaledBorrows: "29477579449286",
    depositIndex: "1013996078459032711",
    borrowIndex: "1101752379469435035",
    lastUpdateTime: "1798811188",
    reserves: "110838312336",
    price: "110000000000000000000",
    ntokenId: "47139789",
    closeFactor: "6000",
    lastUpdated: 1798813356513,
    ...overrides,
  };
}

describe("buildMarketInfoFromRawMarketDataSync API overlay", () => {
  it("attaches API oracle USD and formats price", () => {
    const info = buildMarketInfoFromRawMarketDataSync(
      voiVoiMarket({
        oracleUsdPerToken: 0.00011,
        oraclePriceTimestampSec: 1796278796,
        priceSource: "oracle",
      }),
      "47139778",
      "41877720",
      "voi-mainnet"
    );

    expect(info).not.toBeNull();
    expect(info?.oracleUsdPerToken).toBe(0.00011);
    expect(info?.oraclePriceTimestampSec).toBe(1796278796);
    expect(info?.price).toBe(
      marketInfoFormattedPriceFromUsdPerToken(0.00011, 6)
    );
    expect(info?.isPaused).toBe(false);
  });

  it("keeps snapshot price when API oracle USD is missing or zero", () => {
    const missing = buildMarketInfoFromRawMarketDataSync(
      voiVoiMarket(),
      "47139778",
      "41877720",
      "voi-mainnet"
    );
    const zero = buildMarketInfoFromRawMarketDataSync(
      voiVoiMarket({ oracleUsdPerToken: 0, priceSource: "stored" }),
      "47139778",
      "41877720",
      "voi-mainnet"
    );

    expect(missing?.oracleUsdPerToken).toBeUndefined();
    expect(missing?.price).toBe("110.000000000000");
    expect(zero?.oracleUsdPerToken).toBeUndefined();
    expect(zero?.price).toBe("110.000000000000");
  });

  it("uses the API paused bit", () => {
    const paused = buildMarketInfoFromRawMarketDataSync(
      voiVoiMarket({ paused: true, pauseSource: "stored" }),
      "47139778",
      "41877720",
      "voi-mainnet"
    );
    expect(paused?.isPaused).toBe(true);
  });
});

describe("buildMarketInfoFromRawMarketData", () => {
  it("does not require a client oracle simulate when API USD is present", async () => {
    const info = await buildMarketInfoFromRawMarketData(
      voiVoiMarket({ oracleUsdPerToken: 0.00011 }),
      "47139778",
      "41877720",
      "voi-mainnet",
      { applyOracle: true }
    );
    expect(info?.oracleUsdPerToken).toBe(0.00011);
  });
});
