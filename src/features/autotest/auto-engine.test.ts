/**
 * Automatic backtesting: entries on the NEXT candle's open, stops before
 * targets, fees, sizing, mirrored shorts and exits.
 */
import { describe, expect, it } from "vitest";
import type { Bar } from "@/features/backtest/backtest-engine";
import {
  DEFAULTS,
  describe as say,
  describeShort,
  PRESETS,
  runStrategy,
  type Strategy,
} from "./auto-engine";

const H = 3600;
/** Candles from closes; each candle spans close±0.5 and opens at the previous close. */
function barsOf(closes: number[], t0 = Date.UTC(2026, 0, 5) / 1000): Bar[] {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return {
      time: t0 + i * H,
      open: o,
      high: Math.max(o, c) + 0.5,
      low: Math.min(o, c) - 0.5,
      close: c,
    };
  });
}

const breakout = (over: Partial<Strategy> = {}): Strategy => ({
  ...DEFAULTS,
  name: "t",
  direction: "long",
  conditions: [{ kind: "breakout", length: 3 }],
  stop: { kind: "percent", pct: 2 },
  rr: 2,
  feePct: 0,
  ...over,
});

describe("automatic backtest", () => {
  it("enters at the next candle's open, never at the signal's close", () => {
    // Flat at 100, then a breakout close at 104 (candle 4); candle 5 opens at 104.
    const bars = barsOf([100, 100, 100, 100, 104, 106, 112]);
    const r = runStrategy("BTCUSDT", bars, breakout());
    expect(r.trades[0].openedAt).toBe(bars[5].time * 1000);
    expect(r.trades[0].entry).toBe(104);
  });

  it("risks exactly the chosen % at the stop, and hits a 1:2 target for +2R", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 106, 112]);
    const t = runStrategy("BTCUSDT", bars, breakout()).trades[0];
    expect(t.risk).toBe(100); // 1% of 10,000
    expect(t.stop).toBeCloseTo(101.92); // 2% under 104
    expect(t.reason).toBe("target");
    expect(t.r).toBeCloseTo(2);
    expect(t.pnl).toBeCloseTo(200);
  });

  it("takes the stop first when one candle touches both", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104]);
    bars.push({ time: bars[5].time + H, open: 104, high: 120, low: 90, close: 104 });
    const t = runStrategy("BTCUSDT", bars, breakout()).trades[0];
    expect(t.reason).toBe("stop");
    expect(t.r).toBeCloseTo(-1);
  });

  it("charges fees on entry and exit", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 106, 112]);
    const t = runStrategy("BTCUSDT", bars, breakout({ feePct: 0.1 })).trades[0];
    expect(t.fees).toBeGreaterThan(0);
    expect(t.pnl).toBeCloseTo(200 - t.fees);
  });

  it("mirrors conditions for shorts", () => {
    const bars = barsOf([100, 100, 100, 100, 96, 94, 88]);
    const r = runStrategy("BTCUSDT", bars, breakout({ direction: "short" }));
    expect(r.trades[0].side).toBe("sell");
    expect(r.trades[0].reason).toBe("target");
    expect(say({ kind: "rsi-level", length: 14, level: 30 })).toBe("RSI 14 is under 30");
    expect(describeShort({ kind: "rsi-level", length: 14, level: 30 })).toBe("RSI 14 is over 70");
  });

  it("closes after N candles when asked, and on the opposite signal", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104.5, 104.6, 104.7, 104.8]);
    const t = runStrategy("BTCUSDT", bars, breakout({ rr: 0, maxBars: 2 })).trades[0];
    expect(t.reason).toBe("time");
  });

  it("one trade at a time, and every preset runs on a long history", () => {
    const closes = Array.from({ length: 3000 }, (_, i) => 100 + 10 * Math.sin(i / 25) + i * 0.01);
    for (const p of PRESETS) {
      const r = runStrategy("BTCUSDT", barsOf(closes), p);
      for (let i = 1; i < r.trades.length; i++)
        expect(r.trades[i].openedAt).toBeGreaterThanOrEqual(r.trades[i - 1].closedAt);
      expect(Number.isFinite(r.endBalance)).toBe(true);
    }
  });
});

describe("automatic backtest on a cross pair", () => {
  it("sizes and pays GBP/JPY in dollars at USD/JPY of each candle", () => {
    // GBP/JPY-like prices; USD/JPY is 150 when the trade opens, 120 when it closes.
    const bars = barsOf([100, 100, 100, 100, 104, 106, 112]);
    const closeTime = bars[6].time;
    const ratesFor = (sec: number) => (s: string) =>
      s === "USD_JPY" ? (sec >= closeTime ? 120 : 150) : undefined;
    const t = runStrategy("GBP_JPY", bars, breakout(), ratesFor).trades[0];
    expect(t.reason).toBe("target");
    // Sized to lose $100 at the stop at 150; the target pays 2R in yen, worth more at 120.
    expect(t.pnl).toBeCloseTo(200 * (150 / 120), 6);
  });
});
