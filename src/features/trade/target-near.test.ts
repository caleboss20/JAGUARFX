import { describe, expect, it } from "vitest";
import type { Position } from "./paper-engine";
import { dueNearTarget, towardTarget } from "./target-near";

const short = {
  id: "s",
  symbol: "BTCUSDT",
  side: "sell",
  entry: 43666,
  takeProfit: 42073,
  size: 1,
  stopLoss: 44031,
  openedAt: 0,
} as Position;

describe("near target", () => {
  it("measures the way to the target for a short", () => {
    expect(towardTarget(short, 43666)).toBeCloseTo(0);
    expect(towardTarget(short, 42073)).toBeCloseTo(1);
    expect(towardTarget(short, 42391)).toBeCloseTo(0.8, 2);
  });
  it("tells once per trade and target", () => {
    const told = new Set<string>();
    const due = dueNearTarget([short], () => 42300, 80, told);
    expect(due).toHaveLength(1);
    told.add(due[0].key);
    expect(dueNearTarget([short], () => 42300, 80, told)).toHaveLength(0);
    // Target moved further: tell again when it nears the new one.
    expect(dueNearTarget([{ ...short, takeProfit: 41500 }], () => 41700, 80, told)).toHaveLength(1);
  });
  it("stays quiet before the line and once the target is hit", () => {
    expect(dueNearTarget([short], () => 43000, 80, new Set())).toHaveLength(0);
    expect(dueNearTarget([short], () => 42000, 80, new Set())).toHaveLength(0);
  });
});
