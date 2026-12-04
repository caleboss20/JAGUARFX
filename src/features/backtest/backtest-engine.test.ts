import { describe, expect, it } from "vitest";
import {
  closeTrade,
  exitOn,
  fillOn,
  monteCarlo,
  sizeFor,
  statsOf,
  stepBar,
  stopValid,
  tagStats,
  targetFor,
  type Bar,
  type BtOpen,
} from "./backtest-engine";

const S = "BTCUSDT";
const bar = (time: number, open: number, high: number, low: number, close: number): Bar => ({
  time,
  open,
  high,
  low,
  close,
});
const buy: BtOpen = {
  id: "a",
  side: "buy",
  entry: 100,
  stop: 95,
  target: 110,
  size: 2,
  risk: 10,
  openedAt: 1,
};
const sell: BtOpen = { ...buy, id: "s", side: "sell", stop: 105, target: 90 };

describe("sizing", () => {
  it("risks exactly the amount at the stop", () => {
    expect(sizeFor(S, 100, 100, 95)).toBe(20);
  });
  it("puts the target R:R away from the entry", () => {
    expect(targetFor("buy", 100, 95, 2)).toBe(110);
    expect(targetFor("sell", 100, 105, 2)).toBe(90);
  });
  it("needs the stop on the losing side", () => {
    expect(stopValid("buy", 100, 95)).toBe(true);
    expect(stopValid("buy", 100, 105)).toBe(false);
    expect(stopValid("sell", 100, 105)).toBe(true);
  });
});

describe("exits", () => {
  it("stays open inside the range", () => {
    expect(exitOn(buy, bar(2, 100, 104, 97, 102))).toBeUndefined();
  });
  it("hits the target", () => {
    expect(exitOn(buy, bar(2, 100, 111, 99, 108))).toEqual({ exit: 110, reason: "target" });
    expect(exitOn(sell, bar(2, 100, 101, 89, 92))).toEqual({ exit: 90, reason: "target" });
  });
  it("assumes the stop first when one candle touches both", () => {
    expect(exitOn(buy, bar(2, 100, 112, 94, 100))).toEqual({ exit: 95, reason: "stop" });
  });
  it("fills a gap past the stop at the open", () => {
    expect(exitOn(buy, bar(2, 92, 93, 90, 91))).toEqual({ exit: 92, reason: "stop" });
  });
  it("never closes on the candle it opened on", () => {
    const r = stepBar(S, [buy], bar(1, 100, 120, 80, 100));
    expect(r.open).toHaveLength(1);
  });
  it("closes and works out R", () => {
    const r = stepBar(S, [buy], bar(2, 100, 111, 99, 108));
    expect(r.closed[0]).toMatchObject({ exit: 110, pnl: 20, r: 2, reason: "target" });
  });
});

describe("statsOf", () => {
  it("adds up results, drawdown and losing runs", () => {
    const t = (pnl: number, at: number) =>
      closeTrade(S, { ...buy, id: `t${at}`, risk: 10 }, 100 + pnl / 2, at, "manual");
    const s = statsOf([t(20, 1), t(-10, 2), t(-10, 3), t(30, 4)], 1000);
    expect(s.trades).toBe(4);
    expect(s.winRate).toBe(50);
    expect(s.netPnl).toBe(30);
    expect(s.profitFactor).toBe(2.5);
    expect(s.longestLosingRun).toBe(2);
    expect(s.maxDrawdownPct).toBeCloseTo((20 / 1020) * 100);
    expect(s.curve).toEqual([1000, 1020, 1010, 1000, 1030]);
  });
  it("is empty without trades", () => {
    expect(statsOf([], 500)).toMatchObject({ trades: 0, balance: 500, maxDrawdownPct: 0 });
  });
});

describe("waiting orders", () => {
  const base = { id: "p", stop: 95, target: 110, size: 2, risk: 10, placedAt: 1 };
  it("a buy limit fills when price dips to it", () => {
    const p = { ...base, side: "buy" as const, type: "limit" as const, price: 100 };
    expect(fillOn(p, bar(2, 103, 104, 101, 102))).toBeUndefined();
    expect(fillOn(p, bar(2, 103, 104, 99, 102))).toBe(100);
    expect(fillOn(p, bar(2, 98, 104, 97, 102))).toBe(98); // gapped below: fills at the open
  });
  it("a buy stop fills when price breaks above it", () => {
    const p = { ...base, side: "buy" as const, type: "stop" as const, price: 105 };
    expect(fillOn(p, bar(2, 100, 104, 99, 102))).toBeUndefined();
    expect(fillOn(p, bar(2, 100, 106, 99, 105))).toBe(105);
  });
  it("turns into an open trade, or a stopped one if the same candle hits the stop", () => {
    const p = { ...base, side: "buy" as const, type: "limit" as const, price: 100 };
    const ok = stepBar(S, [], bar(2, 103, 104, 99, 102), [p]);
    expect(ok.open[0]).toMatchObject({ entry: 100, openedAt: 2 });
    expect(ok.pending).toHaveLength(0);
    const bad = stepBar(S, [], bar(2, 103, 104, 94, 96), [p]);
    expect(bad.closed[0]).toMatchObject({ reason: "stop", exit: 95 });
  });
});

describe("monteCarlo", () => {
  it("is the same every time for the same trades", () => {
    const a = monteCarlo([2, -1, -1, 2], { start: 1000, riskPct: 1, trades: 50 });
    const b = monteCarlo([2, -1, -1, 2], { start: 1000, riskPct: 1, trades: 50 });
    expect(a).toEqual(b);
    expect(a!.bands).toHaveLength(51);
    expect(a!.bands[0]).toEqual([1000, 1000, 1000, 1000, 1000]);
  });
  it("orders the bands low to high", () => {
    const m = monteCarlo([1.5, -1], { start: 1000, riskPct: 1, trades: 100 })!;
    for (const b of m.bands) expect([...b].sort((x, y) => x - y)).toEqual(b);
  });
  it("always wins with only winners, and fixed risk adds up exactly", () => {
    const m = monteCarlo([1], { start: 1000, riskPct: 1, riskUsd: 10, trades: 10 })!;
    expect(m.profitChance).toBe(100);
    expect(m.bands[10][2]).toBe(1100);
    expect(m.medianLosingRun).toBe(0);
  });
  it("has nothing to say without trades", () => {
    expect(monteCarlo([], { start: 1000, riskPct: 1, trades: 10 })).toBeUndefined();
  });
});

describe("tagStats", () => {
  it("groups results by tag and flags mistakes", () => {
    const s = tagStats([
      { r: 2, pnl: 20, tags: ["Breakout"] },
      { r: -1, pnl: -10, tags: ["Breakout", "Chased price"] },
      { r: -1, pnl: -10, tags: ["Chased price"] },
      { r: 1, pnl: 10 },
    ]);
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.tag === "Breakout")).toMatchObject({
      trades: 2,
      winRate: 50,
      avgR: 0.5,
      mistake: false,
    });
    expect(s.find((x) => x.tag === "Chased price")).toMatchObject({
      trades: 2,
      totalR: -2,
      mistake: true,
    });
  });
});
