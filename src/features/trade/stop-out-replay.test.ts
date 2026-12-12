import { describe, expect, it } from "vitest";
import { findStopOut, type StopOutTrade } from "./stop-out-replay";

const MIN = 60_000;
const candle = (i: number, low: number, high = low + 100) => ({
  time: i * MIN,
  open: high,
  high,
  low,
  close: high,
});
/** A long of 1 unit from 100, holding $50 of margin. */
const long = (p: Partial<StopOutTrade> = {}): StopOutTrade => ({
  id: "a",
  symbol: "X",
  side: "buy",
  openedAt: -MIN,
  pnlAt: (mid) => mid - 100,
  marginAt: () => 50,
  ...p,
});
const run = (trades: StopOutTrade[], balance = 60) =>
  findStopOut({
    balance,
    balanceSteps: [],
    trades,
    candles: { X: [candle(0, 95), candle(1, 70), candle(2, 40)] },
    barMs: MIN,
    from: 0,
    to: 3 * MIN,
    level: 0.5,
  });

describe("stop out while nobody watched", () => {
  it("finds the first candle under the line, at its worst price", () => {
    // Equity 60 + (low - 100) under 25 (half of 50) means a low under 65: candle 2.
    expect(run([long()])).toEqual({ at: 2 * MIN, id: "a", price: 40 });
  });

  it("picks the biggest loser to close", () => {
    const small = long({ id: "small", pnlAt: (mid) => (mid - 100) / 10 });
    const big = long({ id: "big", pnlAt: (mid) => mid - 100 });
    expect(run([small, big])?.id).toBe("big");
  });

  it("never closes a trade it can't value yet", () => {
    expect(run([long({ pnlAt: () => NaN })])).toBeUndefined();
  });

  it("nothing while the level holds", () => {
    expect(run([long()], 1000)).toBeUndefined();
  });
});
