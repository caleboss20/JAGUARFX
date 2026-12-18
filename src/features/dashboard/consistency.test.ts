/** The consistency score (consistency.ts). */
import { describe, expect, it } from "vitest";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { CONSISTENCY_MIN_TRADES, CONSISTENCY_WINDOW, consistencyScore } from "./consistency";

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Midday, so local-time day keys don't shift a trade to the next day. */
const START = Date.UTC(2026, 11, 1, 12);
let n = 0;

/** A BTC buy risking `risk` dollars ($100 stop distance per BTC). */
function trade(p: { day: number; pnl: number; risk?: number; stop?: boolean; hour?: number }) {
  const size = (p.risk ?? 100) / 100;
  const at = START + p.day * DAY + (p.hour ?? 0) * HOUR;
  return {
    id: `t${++n}`,
    symbol: "BTCUSDT",
    side: "buy",
    entry: 50_000,
    exit: 50_000 + p.pnl / size,
    stopLoss: p.stop === false ? 0 : 49_900,
    size,
    pnl: p.pnl,
    fees: 0,
    openedAt: at - 10 * 60_000,
    closedAt: at,
    reason: p.pnl < 0 ? "stop-loss" : "take-profit",
  } as unknown as ClosedTrade;
}

/** 12 trades over 4 days, each risking about $100 on a $100,000 account (balance barely moves). */
const steady = (pnl: (i: number) => number) =>
  Array.from({ length: 12 }, (_, i) => trade({ day: i % 4, hour: i % 3, pnl: pnl(i) }));

describe("consistencyScore", () => {
  it("says nothing with too few trades or days", () => {
    expect(consistencyScore(steady(() => 10).slice(0, CONSISTENCY_MIN_TRADES - 1), 1e5)).toBeNull();
    const oneDay = Array.from({ length: 12 }, () => trade({ day: 0, pnl: 10 }));
    expect(consistencyScore(oneDay, 1e5)).toBeNull();
  });

  it("gives full marks to the same size every trade and profit spread evenly", () => {
    const c = consistencyScore(
      steady(() => 20),
      1e5,
    )!;
    expect(c.size.points).toBe(50);
    expect(c.day?.bestDayShare).toBeCloseTo(0.25);
    expect(c.day?.points).toBe(50);
    expect(c.score).toBe(100);
  });

  it("takes points off when one day makes most of the profit", () => {
    const trades = [...steady(() => 1), trade({ day: 2, pnl: 500 })];
    const c = consistencyScore(trades, 1e5)!;
    expect(c.day!.bestDayShare).toBeGreaterThan(0.9);
    expect(c.day!.points).toBe(0);
    expect(c.score).toBeLessThanOrEqual(50);
  });

  it("takes points off when size jumps around, and counts trades with no stop as unsteady", () => {
    const wild = steady(() => 20).map((t, i) =>
      i % 2 ? trade({ day: i % 4, pnl: 20, risk: 600 }) : t,
    );
    expect(consistencyScore(wild, 1e5)!.size.points).toBeLessThan(25);
    const noStops = steady(() => 20).map((t, i) =>
      i < 6 ? trade({ day: i % 4, pnl: 20, stop: false }) : t,
    );
    const c = consistencyScore(noStops, 1e5)!;
    expect(c.size.noStop).toBe(6);
    expect(c.size.points).toBe(25);
  });

  it("before you're in profit, scores steady size alone (scaled to 100)", () => {
    const c = consistencyScore(
      steady(() => -10),
      1e5,
    )!;
    expect(c.day).toBeNull();
    expect(c.score).toBe(100);
  });

  it("looks only at the last 30 trades", () => {
    const old = Array.from({ length: 20 }, (_, i) => trade({ day: i % 5, pnl: 5, risk: 900 }));
    const recent = Array.from({ length: CONSISTENCY_WINDOW }, (_, i) =>
      trade({ day: 10 + (i % 5), pnl: 20 }),
    );
    const c = consistencyScore([...old, ...recent], 1e5)!;
    expect(c.trades).toBe(CONSISTENCY_WINDOW);
    expect(c.size.points).toBe(50);
  });
});
