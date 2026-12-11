import { describe, expect, it } from "vitest";
import type { ClosedTrade } from "./paper-engine";
import { exitsOf, partsStory } from "./trade-parts";

// A long from 100, stop 90 (1R = 10), 1 unit, closed in parts.
const base: ClosedTrade = {
  id: "t",
  symbol: "BTCUSDT",
  side: "buy",
  size: 1,
  startSize: 1,
  entry: 100,
  stopLoss: 100, // moved to entry after the first part
  initialStopLoss: 90,
  openedAt: 0,
  closedAt: 9,
  exit: 0,
  reason: "stop-loss",
  pnl: 0,
  fees: 0,
  leverage: 10,
} as ClosedTrade;

describe("a trade closed in parts", () => {
  it("tells each part and the rest, adding up to the real result", () => {
    const t: ClosedTrade = {
      ...base,
      beAfterFirst: true,
      parts: [
        { price: 110, share: 0.5, done: { at: 5, price: 110, size: 0.5, pnl: 4.9, fee: 0.1 } },
      ],
      // half at 110, half back at 100: average exit 105
      exit: 105,
      pnl: 4.7,
    };
    const story = partsStory(t)!;
    expect(story.rows.map((r) => [r.label, r.how])).toEqual([
      ["Part 1", "50% at 1R"],
      ["The rest", "hit the stop"],
    ]);
    expect(story.rows[1].price).toBeCloseTo(100);
    expect(story.rows[1].size).toBeCloseTo(0.5);
    expect(story.rows.reduce((a, r) => a + r.pnl, 0)).toBeCloseTo(story.total);
    expect(story.breakevenAfterFirst).toBe(true);
  });

  it("names parts closed by hand", () => {
    const t: ClosedTrade = {
      ...base,
      reason: "take-profit",
      parts: [
        {
          price: 104,
          share: 0.25,
          manual: true,
          done: { at: 5, price: 104, size: 0.25, pnl: 1, fee: 0 },
        },
      ],
      exit: 119,
      pnl: 15,
    };
    expect(partsStory(t)!.rows.map((r) => r.how)).toEqual([
      "25% closed by hand",
      "reached the target",
    ]);
  });

  it("has nothing to tell for a trade closed in one go", () => {
    expect(partsStory({ ...base, exit: 110, pnl: 10 })).toBeNull();
    expect(partsStory({ ...base, parts: [{ price: 110, share: 0.5 }] })).toBeNull();
  });
});

it("marks each real exit on the chart, never the average", () => {
  const t: ClosedTrade = {
    ...base,
    parts: [{ price: 110, share: 0.5, done: { at: 5, price: 110, size: 0.5, pnl: 4.9, fee: 0.1 } }],
    exit: 105, // the average of 110 and 100
    pnl: 4.7,
  };
  expect(exitsOf(t).map((x) => [x.label, x.price])).toEqual([
    ["Part 1", 110],
    ["Rest", 100],
  ]);
  expect(exitsOf({ ...base, exit: 108, pnl: 8 })).toEqual([
    { label: "Exit", at: base.closedAt, price: 108, pnl: 8 },
  ]);
});
