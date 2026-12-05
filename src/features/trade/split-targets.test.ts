import { describe, expect, it } from "vitest";
import { partHit, splitParts } from "./split-targets";

describe("split take-profit", () => {
  it("puts parts at 1R and 2R in the trade's direction", () => {
    expect(splitParts("half", "buy", 100, 95, 115)).toEqual([{ price: 105, share: 0.5 }]);
    expect(splitParts("thirds", "sell", 100, 105, 85).map((p) => p.price)).toEqual([95, 90]);
  });
  it("drops parts at or past the final target", () => {
    expect(splitParts("thirds", "buy", 100, 95, 108).map((p) => p.price)).toEqual([105]);
    expect(splitParts("half", "buy", 100, 95, 104)).toEqual([]);
  });
  it("runs to no target when there is none", () => {
    expect(splitParts("thirds", "buy", 100, 95, undefined)).toHaveLength(2);
    expect(splitParts("none", "buy", 100, 95, 120)).toEqual([]);
  });
  it("knows when price reaches a part", () => {
    expect(partHit("buy", 105, { bid: 105, ask: 105.2 })).toBe(true);
    expect(partHit("buy", 105, { bid: 104.9, ask: 105.1 })).toBe(false);
    expect(partHit("sell", 95, { bid: 94.8, ask: 95 })).toBe(true);
  });
});
