/** Helper rates at a past moment: the minute's own price, never a guess. */
import { describe, expect, it } from "vitest";
import { coversAt, MAX_RATE_GAP_MS, rateAt, ratesAt, withHelpers } from "./cross-rates";

const MIN = 60_000;
const c = (time: number, close: number) => ({ time, open: close, high: close, low: close, close });

describe("rateAt", () => {
  const candles = [c(0, 150), c(MIN, 151), c(2 * MIN, 152)];

  it("uses the candle the moment falls in", () => {
    expect(rateAt(candles, 0)).toBe(150);
    expect(rateAt(candles, MIN + 30_000)).toBe(151);
    expect(rateAt(candles, 10 * MIN)).toBe(152);
  });

  it("uses the first candle for a moment just before it", () => {
    expect(rateAt(candles, -30_000)).toBe(150);
  });

  it("gives nothing when no candle is close enough, or there are none", () => {
    expect(rateAt(candles, 2 * MIN + MAX_RATE_GAP_MS + 1)).toBeUndefined();
    expect(rateAt([], 0)).toBeUndefined();
  });

  it("builds a rate source from fetched candles", () => {
    const src = ratesAt(new Map([["USD_JPY", { candles }]]), MIN);
    expect(src("USD_JPY")).toBe(151);
    expect(src("GBP_USD")).toBeUndefined();
  });

  it("lists the helper markets a replay needs", () => {
    expect(withHelpers(["GBP_JPY", "EUR_GBP", "BTCUSDT"]).sort()).toEqual(
      ["BTCUSDT", "EUR_GBP", "GBP_JPY", "GBP_USD", "USD_JPY"].sort(),
    );
  });

  it("a backtest ahead of its helper history waits", () => {
    expect(coversAt(candles, MIN, MIN)).toBe(true);
    expect(coversAt(candles, 3 * MIN, MIN)).toBe(true); // inside the last candle's reach
    expect(coversAt(candles, 10 * MIN, MIN)).toBe(false);
    expect(coversAt([], 0, MIN)).toBe(false);
  });
});
