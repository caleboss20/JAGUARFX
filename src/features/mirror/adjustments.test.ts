import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import { adjustments, adjustmentsOf, executionGap, gapLine } from "./adjustments";

let n = 0;
/** A long trade risking $10 (1R) with a 2R target unless changed. */
const trade = (p: Partial<MirrorTrade>): MirrorTrade => ({
  id: `t${++n}`,
  symbol: "BTCUSDT",
  side: "buy",
  entry: 100,
  exit: 100,
  stopLoss: 90,
  initialStopLoss: 90,
  takeProfit: 120,
  initialTakeProfit: 120,
  size: 1,
  pnl: 0,
  openedAt: n * 1000,
  closedAt: n * 1000 + 500,
  reason: "take-profit",
  ...p,
});

describe("how you change a trade once it's open", () => {
  it("names each change", () => {
    expect(adjustmentsOf(trade({ reason: "manual", pnl: 5 }))).toEqual(["early-win"]);
    expect(adjustmentsOf(trade({ reason: "manual", pnl: -4 }))).toEqual(["early-loss"]);
    expect(adjustmentsOf(trade({ reason: "stop-loss", pnl: -20, stopLoss: 80 }))).toEqual([
      "stop-further",
    ]);
    expect(adjustmentsOf(trade({ takeProfit: 140, pnl: 40 }))).toEqual(["target-further"]);
    expect(adjustmentsOf(trade({ pnl: 20 }))).toEqual([]);
  });

  it("groups them, most common first, with what they made", () => {
    const rows = adjustments([
      trade({ reason: "manual", pnl: 5 }),
      trade({ reason: "manual", pnl: 3 }),
      trade({ reason: "stop-loss", pnl: -20, stopLoss: 80 }),
      trade({ pnl: 20 }),
    ]);
    expect(rows.map((r) => [r.kind, r.trades, r.net])).toEqual([
      ["early-win", 2, 8],
      ["stop-further", 1, -20],
    ]);
    expect(rows[0].avgR).toBeCloseTo(0.4);
  });
});

describe("the execution gap", () => {
  it("compares the target you first set with what you kept", () => {
    const g = executionGap([
      trade({ reason: "manual", pnl: 5 }),
      trade({ reason: "manual", pnl: 5 }),
      // The target was moved to 4R, but the plan was 2R.
      trade({ reason: "manual", pnl: 5, takeProfit: 140 }),
    ])!;
    expect(g.plannedR).toBeCloseTo(2);
    expect(g.keptR).toBeCloseTo(0.5);
    expect(gapLine(g)).toMatch(/kept only 0.5R.*25% of your own plan/);
  });

  it("praises a plan followed through", () => {
    const g = executionGap([trade({ pnl: 20 }), trade({ pnl: 20 }), trade({ pnl: 19 })])!;
    expect(gapLine(g)).toMatch(/follow your plan through/);
  });

  it("needs a few winners with a target first", () => {
    expect(executionGap([trade({ pnl: 20 })])).toBeNull();
  });
});
