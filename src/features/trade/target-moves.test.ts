/** Target moves: further away (or removed) counts; closer doesn't. */
import { describe, expect, it } from "vitest";
import { targetMovedFurther, wayToTarget } from "./target-moves";

describe("moving the target further", () => {
  it("a buy's target moved up, a sell's moved down, or removed", () => {
    expect(targetMovedFurther("buy", 100, 110)).toBe(true);
    expect(targetMovedFurther("sell", 100, 90)).toBe(true);
    expect(targetMovedFurther("buy", 100, undefined)).toBe(true);
  });

  it("moving it closer, or adding one, isn't counted", () => {
    expect(targetMovedFurther("buy", 110, 105)).toBe(false);
    expect(targetMovedFurther("sell", 90, 95)).toBe(false);
    expect(targetMovedFurther("buy", undefined, 110)).toBe(false);
  });
});

describe("how close price was when you moved it", () => {
  it("as a share of the way from entry to target", () => {
    expect(wayToTarget("buy", 100, 110, 109)).toBeCloseTo(0.9);
    expect(wayToTarget("sell", 100, 90, 95)).toBeCloseTo(0.5);
    expect(wayToTarget("buy", 100, 110, 98)).toBe(0);
    expect(wayToTarget("buy", 100, undefined, 105)).toBeUndefined();
  });
});
