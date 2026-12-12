import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import {
  leftAlone,
  leftAloneTotals,
  mistakesLedger,
  targetMoveResult,
  targetMoveTotals,
} from "./mistakes";

const H = 3_600_000;
let n = 0;
const trade = (p: Partial<MirrorTrade>): MirrorTrade => ({
  id: `t${++n}`,
  symbol: "BTCUSDT",
  side: "buy",
  entry: 100,
  exit: 100,
  stopLoss: 90,
  initialStopLoss: 90,
  size: 1, // 1R = $10
  pnl: 0,
  openedAt: n * 10 * H,
  closedAt: n * 10 * H + H,
  reason: "manual",
  ...p,
});

describe("mistakesLedger", () => {
  it("costs tagged mistakes on losers, costliest first", () => {
    const a = trade({ pnl: -10 });
    const b = trade({ pnl: -5 });
    const win = trade({ pnl: 20 });
    const rows = mistakesLedger([a, b, win], {
      [a.id]: { mistakes: ["Entered too early"] },
      [b.id]: { mistakes: ["Entered too early", "Chased the price (FOMO)"] },
      [win.id]: { mistakes: ["Closed too early"] },
    });
    expect(rows).toEqual([
      { label: "Entered too early", trades: 2, cost: 15 },
      { label: "Chased the price (FOMO)", trades: 1, cost: 5 },
    ]);
  });

  it("a stop moved further costs only the part beyond the planned loss", () => {
    const t = trade({ stopLoss: 80, pnl: -18 }); // planned -$10, lost $18
    const rows = mistakesLedger([t], { [t.id]: { mistakes: ["Moved my stop"] } });
    expect(rows).toEqual([{ label: "Moved my stop further", trades: 1, cost: 8 }]);
  });
});

describe("leftAlone", () => {
  const base = { takeProfit: 120, pnl: 5, exit: 105 }; // 1:2, closed at +$5
  it("target first: closing early cost you", () => {
    const t = trade(base);
    const r = leftAlone(t, [
      { time: t.closedAt, high: 110, low: 95 },
      { time: t.closedAt + H, high: 121, low: 100 },
    ]);
    expect(r).toEqual({ outcome: "target", ifLeft: 20, diff: 15 });
  });
  it("stop first: closing early saved you; a candle touching both counts as the stop", () => {
    const t = trade(base);
    const r = leftAlone(t, [{ time: t.closedAt, high: 125, low: 85 }]);
    expect(r).toEqual({ outcome: "stop", ifLeft: -10, diff: -15 });
    expect(leftAloneTotals([r!])).toMatchObject({ cost: 0, saved: 15, toStop: 1 });
  });
  it("skips trades that closed on their own or had no target", () => {
    expect(leftAlone(trade({ ...base, reason: "take-profit" }), [])).toBeNull();
    expect(leftAlone(trade({ pnl: 5 }), [])).toBeNull();
  });
});

describe("moving your target, in dollars", () => {
  const T0 = Date.UTC(2026, 11, 12, 7, 0);
  const MINUTE = 60_000;
  const base = {
    id: "m",
    symbol: "BTCUSDT",
    side: "buy" as const,
    entry: 100,
    stopLoss: 100,
    initialStopLoss: 95,
    initialTakeProfit: 110,
    takeProfit: 125,
    size: 1,
    exit: 100,
    pnl: 0.5,
    openedAt: T0,
    closedAt: T0 + 60 * MINUTE,
    reason: "stop-loss" as const,
  };
  const c = (m: number, high: number, low: number) => ({ time: T0 + m * MINUTE, high, low });

  it("price reached your first target: the difference is what moving it cost", () => {
    const r = targetMoveResult(base, [c(10, 111, 99)], MINUTE)!;
    expect(r).toEqual({ reached: true, diff: 10 - 0.5 });
  });

  it("price never reached it: moving it cost nothing you could have banked", () => {
    expect(targetMoveResult(base, [c(10, 108, 99)], MINUTE)).toEqual({ reached: false, diff: 0 });
  });

  it("a target you didn't move isn't counted", () => {
    expect(
      targetMoveResult({ ...base, takeProfit: 110 }, [c(10, 111, 99)], MINUTE),
    ).toBeUndefined();
  });

  it("adds up both ways, honestly", () => {
    const totals = targetMoveTotals([
      { reached: true, diff: 9.5 },
      { reached: true, diff: -15 },
      { reached: false, diff: 0 },
    ]);
    expect(totals).toEqual({ moved: 3, reached: 2, cost: 9.5, paid: 15 });
  });
});
