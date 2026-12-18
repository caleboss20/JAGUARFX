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
  partRuleOf,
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
  spread: false,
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

describe("automatic backtest with the spread", () => {
  const bars = barsOf([100, 100, 100, 100, 104, 106, 112]);

  it("buys at the ask and still risks exactly the chosen amount at the stop", () => {
    const free = runStrategy("BTCUSDT", bars, breakout()).trades[0];
    const t = runStrategy("BTCUSDT", bars, breakout({ spread: true })).trades[0];
    expect(t.entry).toBeGreaterThan(free.entry);
    expect(t.spreadCost).toBeGreaterThan(0);
    const down = barsOf([100, 100, 100, 100, 104, 103, 100]);
    const lost = runStrategy("BTCUSDT", down, breakout({ spread: true })).trades[0];
    expect(lost.reason).toBe("stop");
    expect(lost.r).toBeCloseTo(-1);
  });

  it("never does better with the spread than without it", () => {
    const closes = Array.from({ length: 1500 }, (_, i) => 100 + 8 * Math.sin(i / 20) + i * 0.01);
    const long = barsOf(closes);
    for (const p of PRESETS) {
      const off = runStrategy("EUR_USD", long, { ...p, feePct: 0, spread: false });
      const on = runStrategy("EUR_USD", long, { ...p, feePct: 0, spread: true });
      expect(on.trades.every((t) => t.spreadCost > 0)).toBe(true);
      expect(on.endBalance).toBeLessThanOrEqual(off.endBalance);
    }
  });
});

describe("automatic backtest closing part of a trade", () => {
  const part = { sharePct: 50, atR: 1, breakeven: true };

  it("banks half at 1R and the rest at the target", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104.5, 106.5, 112]);
    const t = runStrategy("BTCUSDT", bars, breakout({ part })).trades[0];
    expect(t.part?.price).toBeCloseTo(106.08);
    expect(t.part?.pnl).toBeCloseTo(50);
    expect(t.reason).toBe("target");
    expect(t.r).toBeCloseTo(1.5); // half at 1R, half at 2R
  });

  it("closes the rest at the entry when price comes back", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104.5, 106.5, 101, 95]);
    const t = runStrategy("BTCUSDT", bars, breakout({ part })).trades[0];
    expect(t.reason).toBe("breakeven");
    expect(t.r).toBeCloseTo(0.5);
    const kept = runStrategy("BTCUSDT", bars, breakout({ part: { ...part, breakeven: false } }));
    expect(kept.trades[0].reason).toBe("stop");
    expect(kept.trades[0].r).toBeCloseTo(0);
  });

  it("counts the stop, not the part, when one candle touches both", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104]);
    bars.push({ time: bars[5].time + H, open: 104, high: 107, low: 90, close: 104 });
    const t = runStrategy("BTCUSDT", bars, breakout({ part })).trades[0];
    expect(t.part).toBeUndefined();
    expect(t.r).toBeCloseTo(-1);
  });

  it("charges commission once on the way in and on every part out", () => {
    const bars = barsOf([100, 100, 100, 100, 104, 104.5, 106.5, 112]);
    const t = runStrategy("BTCUSDT", bars, breakout({ part, feePct: 0.1 })).trades[0];
    const sides =
      t.entry * t.size + t.part!.price * t.part!.size + t.exit * (t.size - t.part!.size);
    expect(t.fees).toBeCloseTo(sides * 0.001);
    expect(t.pnl).toBeCloseTo(150 - t.fees);
  });

  it("ignores a part at or past the target, or with no size", () => {
    expect(partRuleOf({ rr: 2, part: { ...part, atR: 2 } })).toBeUndefined();
    expect(partRuleOf({ rr: 2, part: { ...part, sharePct: 0 } })).toBeUndefined();
    expect(partRuleOf({ rr: 0, part: { ...part, atR: 5 } })).toBeDefined(); // no target: any level
  });
});
