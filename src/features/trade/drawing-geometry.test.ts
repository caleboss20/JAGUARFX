import { describe, expect, it } from "vitest";
import {
  arrowMarkerPoints,
  controlThrough,
  dashArray,
  FIB_LEVEL_SETS,
  fibColor,
  rotatedRectCorners,
  toClosedPath,
  toPoints,
} from "./drawing-geometry";

describe("dashArray", () => {
  it("is undefined (solid) for solid lines", () => {
    expect(dashArray("solid", 2)).toBeUndefined();
  });
  it("scales dashes and dots with the line width", () => {
    expect(dashArray("dashed", 1)).toBe("4 3");
    expect(dashArray("dashed", 2)).toBe("8 6");
    expect(dashArray("dotted", 2)).toBe("2 4");
  });
});

describe("fibColor", () => {
  it("uses TradingView's retracement colours", () => {
    expect(fibColor(0.618)).toBe("#089981");
    expect(fibColor(0.5)).toBe("#4caf50");
  });
  it("falls back to the extra colours, then grey", () => {
    expect(fibColor(1.272)).toBe("#9c27b0");
    expect(fibColor(4.236)).toBe("#787b86");
  });
  it("offers toggleable levels for every fib tool", () => {
    for (const tool of [
      "fib",
      "fibext",
      "fibchannel",
      "fibtime",
      "fibfan",
      "fibcircle",
      "fibarc",
    ]) {
      expect(FIB_LEVEL_SETS[tool]?.length).toBeGreaterThan(0);
    }
  });
});

describe("arrowMarkerPoints", () => {
  const tail = { x: 0, y: 0 };
  const tip = { x: 100, y: 0 };

  it("returns 7 corners with the tip exactly where the arrow points", () => {
    const pts = arrowMarkerPoints(tail, tip, 1.5);
    expect(pts).toHaveLength(7);
    expect(pts[3]).toEqual(tip);
  });

  it("is symmetric around the arrow's line", () => {
    const pts = arrowMarkerPoints(tail, tip, 2);
    // Corner i mirrors corner 6 - i across y = 0.
    for (let i = 0; i < 3; i++) {
      expect(pts[i].x).toBeCloseTo(pts[6 - i].x);
      expect(pts[i].y).toBeCloseTo(-pts[6 - i].y);
    }
  });

  it("keeps the head within 45% of a short arrow", () => {
    const pts = arrowMarkerPoints(tail, { x: 20, y: 0 }, 3);
    const neckX = pts[2].x; // where the head starts
    expect(20 - neckX).toBeLessThanOrEqual(20 * 0.45 + 1e-9);
  });

  it("doesn't divide by zero when tail and tip are the same point", () => {
    const pts = arrowMarkerPoints(tail, tail, 1);
    for (const p of pts) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });
});

describe("rotatedRectCorners", () => {
  it("builds an upright box when a-b is horizontal", () => {
    const [a, b, c, d] = rotatedRectCorners({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 3, y: 5 });
    expect(a).toEqual({ x: 0, y: 0 });
    expect(b).toEqual({ x: 10, y: 0 });
    expect(c.x).toBeCloseTo(10);
    expect(c.y).toBeCloseTo(5);
    expect(d.x).toBeCloseTo(0);
    expect(d.y).toBeCloseTo(5);
  });

  it("measures the width square to a tilted side", () => {
    // a-b at 45°; c is 2√2 away from the line, on its left.
    const corners = rotatedRectCorners({ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 });
    const [a, , , d] = corners;
    const width = Math.hypot(d.x - a.x, d.y - a.y);
    expect(width).toBeCloseTo(2 * Math.SQRT2);
    // The width side is perpendicular to a-b (dot product 0).
    expect((d.x - a.x) * 4 + (d.y - a.y) * 4).toBeCloseTo(0);
  });
});

describe("controlThrough", () => {
  it("makes the quadratic curve pass through c at its middle", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const c = { x: 50, y: -40 };
    const q = controlThrough(a, b, c);
    // Quadratic Bézier at t = 0.5: a/4 + q/2 + b/4
    const mid = { x: a.x / 4 + q.x / 2 + b.x / 4, y: a.y / 4 + q.y / 2 + b.y / 4 };
    expect(mid.x).toBeCloseTo(c.x);
    expect(mid.y).toBeCloseTo(c.y);
  });
});

describe("SVG helpers", () => {
  const pts = [
    { x: 1, y: 2 },
    { x: 3, y: 4 },
    { x: 5, y: 6 },
  ];
  it("formats polygon points", () => {
    expect(toPoints(pts)).toBe("1,2 3,4 5,6");
  });
  it("formats a closed path", () => {
    expect(toClosedPath(pts)).toBe("M 1 2 L 3 4 L 5 6 Z");
  });
});
