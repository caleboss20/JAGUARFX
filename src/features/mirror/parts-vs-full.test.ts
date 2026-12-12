import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import {
  closedInParts,
  heldOutcome,
  partsVsFull,
  partsVsFullTotals,
  riskOf,
  VERDICT_MIN_TRADES,
  type PartsVsFull,
} from "./parts-vs-full";

const M = 60_000;
const T0 = Date.UTC(2026, 11, 1, 10);
const part = { done: { at: T0 + 5 * M, price: 110, size: 0.5, pnl: 5, fee: 0 } };
let n = 0;
/** A 1:3 buy: entry 100, stop 90 (1R = $10 on size 1), target 130; half banked at 110. */
const trade = (p: Partial<MirrorTrade & { fees: number }> = {}) =>
  ({
    id: `t${++n}`,
    symbol: "BTCUSDT",
    side: "buy",
    entry: 100,
    exit: 105,
    stopLoss: 100, // moved to breakeven after the part
    initialStopLoss: 90,
    takeProfit: 130,
    size: 1,
    pnl: 5,
    openedAt: T0,
    closedAt: T0 + 20 * M,
    reason: "stop-loss",
    parts: [part],
    ...p,
  }) as MirrorTrade & { fees?: number };
const c = (min: number, high: number, low: number) => ({ time: T0 + min * M, high, low });

describe("closedInParts", () => {
  it("needs at least one part that closed", () => {
    expect(closedInParts(trade())).toBe(true);
    expect(closedInParts(trade({ parts: [{}] }))).toBe(false);
    expect(closedInParts(trade({ parts: undefined }))).toBe(false);
  });
});

describe("heldOutcome", () => {
  it("follows the price from entry to the target or the FIRST stop", () => {
    // Dips to breakeven (where the real trade stopped) but never to the first stop, then the target.
    const candles = [c(5, 111, 104), c(20, 103, 99.5), c(60, 131, 110)];
    expect(heldOutcome(trade(), candles)).toBe("target");
    expect(heldOutcome(trade(), [c(5, 111, 104), c(30, 101, 89)])).toBe("stop");
    expect(heldOutcome(trade(), [c(5, 111, 104)])).toBe("open");
  });

  it("assumes the stop when one candle touched both, and skips the entry candle", () => {
    expect(heldOutcome(trade(), [c(5, 131, 89)])).toBe("stop");
    expect(heldOutcome(trade({ openedAt: T0 + 30_000 }), [c(0, 131, 95)])).toBe("open");
  });

  it("uses the target you first set, and works for sells", () => {
    expect(heldOutcome(trade({ initialTakeProfit: 120, takeProfit: 150 }), [c(5, 121, 100)])).toBe(
      "target",
    );
    const sell = trade({
      side: "sell",
      entry: 100,
      initialStopLoss: 110,
      stopLoss: 110,
      takeProfit: 70,
    });
    expect(heldOutcome(sell, [c(5, 105, 69)])).toBe("target");
  });
});

describe("partsVsFull", () => {
  it("compares what you made with what holding would have made, after the same costs", () => {
    const r = partsVsFull(trade({ fees: 1, pnl: 4 }), [c(60, 131, 101)]);
    expect(r).toMatchObject({ outcome: "target", withParts: 4, ifHeld: 29 }); // 3R = $30, less $1 fees
    const s = partsVsFull(trade({ fees: 1, pnl: 4 }), [c(60, 101, 89)]);
    expect(s).toMatchObject({ outcome: "stop", ifHeld: -11 });
  });

  it("leaves out trades it can't measure", () => {
    expect(partsVsFull(trade({ parts: undefined }), [])).toBeNull();
    expect(partsVsFull(trade({ takeProfit: undefined }), [])).toBeNull();
    expect(partsVsFull(trade({ initialStopLoss: 100, stopLoss: 100 }), [])).toBeNull();
  });
});

describe("partsVsFullTotals", () => {
  const r = (outcome: PartsVsFull["outcome"], withParts: number, ifHeld: number): PartsVsFull => ({
    id: `r${++n}`,
    outcome,
    withParts,
    ifHeld,
  });

  it("waits for enough decided trades before a verdict", () => {
    const t = partsVsFullTotals([r("target", 5, 30), r("open", 5, 0)]);
    expect(t).toMatchObject({ decided: 1, open: 1, verdict: "early", reachedTarget: 1 });
  });

  it("says holding paid better, or parts did, or about the same", () => {
    const held = Array.from({ length: VERDICT_MIN_TRADES }, () => r("target", 5, 30));
    expect(partsVsFullTotals(held, 100).verdict).toBe("held");
    const parts = Array.from({ length: VERDICT_MIN_TRADES }, () => r("stop", 5, -10));
    const pt = partsVsFullTotals(parts, 100);
    expect(pt).toMatchObject({
      verdict: "parts",
      partsBetter: VERDICT_MIN_TRADES,
      reachedStop: 10,
    });
    const mixed = [
      ...Array.from({ length: 5 }, () => r("target", 5, 30)),
      ...Array.from({ length: 5 }, () => r("stop", 30, 5)),
    ];
    expect(partsVsFullTotals(mixed, 100).verdict).toBe("same");
  });

  it("adds up the risk of the decided trades only", () => {
    const a = trade();
    const b = trade();
    expect(
      riskOf(
        [a, b],
        [
          { id: a.id, outcome: "target", withParts: 0, ifHeld: 0 },
          { id: b.id, outcome: "open", withParts: 0, ifHeld: 0 },
        ],
      ),
    ).toBeCloseTo(10);
  });
});
