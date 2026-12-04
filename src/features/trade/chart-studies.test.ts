import { describe, expect, it } from "vitest";
import {
  bollinger,
  clampSetting,
  DEFAULT_INDICATORS,
  ema,
  heikinAshi,
  macd,
  readIndicators,
  rsi,
  sma,
  atr,
  stochastic,
} from "./chart-studies";

describe("moving averages", () => {
  it("SMA averages the last n closes", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });
  it("EMA starts from the SMA, then weights recent prices more", () => {
    // 1..10 with n = 3: seed 2 at the third value, then k = 0.5 each step.
    expect(ema([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3)).toEqual([null, null, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("EMA waits for real values when the series starts empty", () => {
    expect(ema([null, null, 2, 4, 6], 2)).toEqual([null, null, null, 3, 5]);
  });
});

describe("Bollinger Bands", () => {
  it("are the average ± 2 standard deviations", () => {
    // Mean 5, population standard deviation 2.
    const b = bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect(b.mid.at(-1)).toBe(5);
    expect(b.upper.at(-1)).toBe(9);
    expect(b.lower.at(-1)).toBe(1);
    expect(b.upper[6]).toBeNull();
  });
});

describe("RSI (Wilder)", () => {
  // StockCharts ChartSchool's worked example (14-period RSI, QQQQ closes).
  // Their spreadsheet rounds the averages to 2 decimals and prints 70.53,
  // 66.32, ...; computed exactly (as in the timestored.com kdb+ version of
  // the same example) the values are 70.46414, 66.24962, ...
  const closes = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28,
    46.28, 46.0, 46.03, 46.41, 46.22, 45.64,
  ];
  it("matches the textbook numbers", () => {
    const out = rsi(closes, 14);
    expect(out.slice(0, 14).every((v) => v === null)).toBe(true);
    expect(out[14]).toBeCloseTo(70.46414, 4);
    expect(out[15]).toBeCloseTo(66.24962, 4);
    // Within rounding of the spreadsheet's printed values.
    const printed = [70.53, 66.32, 66.55, 69.41, 66.36, 57.97];
    out.slice(14).forEach((v, i) => expect(Math.abs(v! - printed[i])).toBeLessThan(0.1));
  });
  it("is 100 when price only went up, 50 when it never moved", () => {
    expect(rsi([1, 2, 3, 4], 2).at(-1)).toBe(100);
    expect(rsi([5, 5, 5, 5], 2).at(-1)).toBe(50);
  });
});

describe("MACD", () => {
  it("is zero on a flat market", () => {
    const m = macd(Array(40).fill(10), 12, 26, 9);
    expect(m.line.at(-1)).toBe(0);
    expect(m.signal.at(-1)).toBe(0);
    expect(m.hist.at(-1)).toBe(0);
    expect(m.line[24]).toBeNull();
    expect(m.signal[32]).toBeNull();
    expect(m.signal[33]).toBe(0);
  });
  it("is positive while price keeps rising", () => {
    const up = Array.from({ length: 60 }, (_, i) => 100 + i);
    expect(macd(up, 12, 26, 9).line.at(-1)).toBeGreaterThan(0);
  });
});

describe("Heikin Ashi", () => {
  it("averages each candle with the one before", () => {
    const ha = heikinAshi([
      { time: 1, open: 10, high: 14, low: 8, close: 12 },
      { time: 2, open: 12, high: 16, low: 11, close: 15 },
    ]);
    expect(ha[0]).toEqual({ time: 1, open: 11, high: 14, low: 8, close: 11 });
    // close = (12+16+11+15)/4 = 13.5; open = (11 + 11)/2 = 11
    expect(ha[1]).toEqual({ time: 2, open: 11, high: 16, low: 11, close: 13.5 });
  });
});

describe("saved settings", () => {
  it("fills in defaults and ignores broken values", () => {
    expect(readIndicators("")).toEqual(DEFAULT_INDICATORS);
    expect(readIndicators("{bad json")).toEqual(DEFAULT_INDICATORS);
    const s = readIndicators(
      JSON.stringify({ rsi: { on: true, period: 9000 }, sma: { on: "yes" } }),
    );
    expect(s.rsi).toEqual({ on: true, period: 500 });
    expect(s.sma).toEqual(DEFAULT_INDICATORS.sma);
  });
  it("keeps numbers sensible", () => {
    expect(clampSetting("period", 0)).toBe(1);
    expect(clampSetting("period", 20.6)).toBe(21);
    expect(clampSetting("mult", 9)).toBe(5);
    expect(clampSetting("mult", 2.25)).toBe(2.3);
  });
});

describe("ATR and Stochastic", () => {
  const bar = (high: number, low: number, close: number) => ({ open: close, high, low, close });

  it("ATR averages true ranges, gaps included, then smooths Wilder-style", () => {
    const bars = [bar(11, 9, 10), bar(12, 10, 11), bar(15, 13, 14)]; // TR 2, 2, 4 (gap from 11)
    expect(atr(bars, 2)).toEqual([null, 2, 3]);
  });

  it("Stochastic is 100 at the top of the range and 0 at the bottom", () => {
    const up = [bar(10, 8, 9), bar(11, 9, 10), bar(12, 10, 12)];
    expect(stochastic(up, 3, 1, 1).k.at(-1)).toBe(100);
    const down = [bar(12, 10, 11), bar(11, 9, 10), bar(10, 8, 8)];
    expect(stochastic(down, 3, 1, 1).k.at(-1)).toBe(0);
  });

  it("%D is the average of %K", () => {
    const bars = Array.from({ length: 8 }, (_, i) => bar(10 + i, 8 + i, 9 + (i % 3)));
    const s = stochastic(bars, 3, 1, 2);
    const i = bars.length - 1;
    expect(s.d[i]).toBeCloseTo(((s.k[i] ?? 0) + (s.k[i - 1] ?? 0)) / 2);
  });

  it("new indicators start off", () => {
    expect(DEFAULT_INDICATORS.atr.on).toBe(false);
    expect(readIndicators('{"stoch":{"on":true,"k":5}}').stoch).toEqual({
      on: true,
      k: 5,
      smooth: 3,
      d: 3,
    });
  });
});
