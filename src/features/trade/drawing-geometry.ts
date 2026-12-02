/**
 * Pure geometry and style helpers for the chart drawing tools.
 *
 * Everything here works in screen pixels (x to the right, y down) and has no
 * React, DOM or chart dependency, so it can be unit-tested on its own
 * (see drawing-geometry.test.ts). The renderer, components/drawing-layer.tsx,
 * converts chart time / price to pixels first and then calls these.
 */

/** A point in screen pixels. */
export type Pt = { x: number; y: number };

/** Line style of a drawing, as picked in the drawing options bar. */
export type LineStyle = { color: string; width: number; dash: "solid" | "dashed" | "dotted" };

/**
 * SVG `stroke-dasharray` for a line style, scaled to the stroke width so a
 * thick dashed line keeps the same look as a thin one. `undefined` = solid.
 */
export function dashArray(dash: LineStyle["dash"], width: number): string | undefined {
  if (dash === "dashed") return `${width * 4} ${width * 3}`;
  if (dash === "dotted") return `${width} ${width * 2}`;
  return undefined;
}

// ---------------------------------------------------------------------------
// Fibonacci levels and colours (TradingView's defaults)
// ---------------------------------------------------------------------------

/** Fib retracement levels with their colours. 0 = swing end, 1 = swing start. */
export const FIB_LEVELS = [
  { level: 0, color: "#787b86" },
  { level: 0.236, color: "#f23645" },
  { level: 0.382, color: "#ff9800" },
  { level: 0.5, color: "#4caf50" },
  { level: 0.618, color: "#089981" },
  { level: 0.786, color: "#00bcd4" },
  { level: 1, color: "#787b86" },
  { level: 1.618, color: "#2962ff" },
] as const;

/** Colours for levels the retracement doesn't use (fans, extensions...). */
const FIB_EXTRA_COLORS: Record<string, string> = {
  "0.25": "#ff9800",
  "0.75": "#00bcd4",
  "1.272": "#9c27b0",
  "2.618": "#f23645",
};
const FIB_FALLBACK_COLOR = "#787b86";

/** Colour of a fib level: the retracement palette first, then the extras, else grey. */
export function fibColor(level: number): string {
  return (
    FIB_LEVELS.find((l) => l.level === level)?.color ??
    FIB_EXTRA_COLORS[String(level)] ??
    FIB_FALLBACK_COLOR
  );
}

export const FIB_EXT_LEVELS = [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618];
export const FIB_CHANNEL_LEVELS = [0, 0.382, 0.5, 0.618, 1, 1.618];
/** Fib time zones: vertical lines at these multiples of the a-b distance. */
export const FIB_TIME_ZONES = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55];
export const TIME_ZONE_COLORS = [
  "#787b86",
  "#2962ff",
  "#2962ff",
  "#089981",
  "#ff9800",
  "#f23645",
  "#9c27b0",
  "#00bcd4",
];
export const FIB_FAN_LEVELS = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
export const FIB_CIRCLE_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
export const FIB_ARC_LEVELS = [0.382, 0.5, 0.618, 1];

/** Levels that can be switched on / off in Settings, per Fibonacci tool type. */
export const FIB_LEVEL_SETS: Partial<Record<string, number[]>> = {
  fib: FIB_LEVELS.map((l) => l.level),
  fibext: FIB_EXT_LEVELS,
  fibchannel: FIB_CHANNEL_LEVELS,
  fibtime: FIB_TIME_ZONES,
  fibfan: FIB_FAN_LEVELS,
  fibcircle: FIB_CIRCLE_LEVELS,
  fibarc: FIB_ARC_LEVELS,
};

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

/**
 * Outline of the bold "Arrow marker": a tapered shaft from `tail` to an
 * arrow head whose tip is exactly at `tip`. Thicker lines give a bigger head.
 *
 * @returns the 7 corners, in order, ready for an SVG polygon.
 */
export function arrowMarkerPoints(tail: Pt, tip: Pt, lineWidth: number): Pt[] {
  const len = Math.hypot(tip.x - tail.x, tip.y - tail.y) || 1;
  const ux = (tip.x - tail.x) / len; // unit vector along the arrow
  const uy = (tip.y - tail.y) / len;
  const nx = -uy; // unit normal (to the arrow's left)
  const ny = ux;

  // The head takes at most 45% of a short arrow, so it never swallows the shaft.
  const headLength = Math.min(len * 0.45, 12 + lineWidth * 4);
  const headHalfWidth = 7 + lineWidth * 2.5;
  const shaftHalfWidth = 2 + lineWidth;
  const neck = { x: tip.x - ux * headLength, y: tip.y - uy * headLength };
  const side = (p: Pt, k: number): Pt => ({ x: p.x + nx * k, y: p.y + ny * k });

  return [
    side(tail, shaftHalfWidth * 0.4), // narrow tail
    side(neck, shaftHalfWidth),
    side(neck, headHalfWidth),
    tip,
    side(neck, -headHalfWidth),
    side(neck, -shaftHalfWidth),
    side(tail, -shaftHalfWidth * 0.4),
  ];
}

/**
 * Corners of the "Rotated rectangle": `a`-`b` is one side, and `c` sets the
 * width, measured square (perpendicular) to that side. `c` may be on either
 * side of the line; it doesn't have to sit on a corner.
 *
 * @returns [a, b, b + width, a + width]
 */
export function rotatedRectCorners(a: Pt, b: Pt, c: Pt): [Pt, Pt, Pt, Pt] {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  // Signed distance of c from the a-b line, along the normal.
  const width = (c.x - a.x) * nx + (c.y - a.y) * ny;
  return [
    a,
    b,
    { x: b.x + nx * width, y: b.y + ny * width },
    { x: a.x + nx * width, y: a.y + ny * width },
  ];
}

/**
 * Control point of a quadratic curve from `a` to `b` that passes THROUGH `c`
 * at its middle (t = 0.5). Used by the Arc, so the bulge lands exactly where
 * you clicked rather than short of it.
 *
 * B(0.5) = a/4 + q/2 + b/4 = c  =>  q = 2c - (a + b) / 2
 */
export function controlThrough(a: Pt, b: Pt, c: Pt): Pt {
  return { x: 2 * c.x - (a.x + b.x) / 2, y: 2 * c.y - (a.y + b.y) / 2 };
}

/** Points as an SVG `points` attribute ("x,y x,y ..."). */
export const toPoints = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(" ");

/** A closed SVG path through the points. */
export const toClosedPath = (pts: Pt[]) =>
  pts.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ") + " Z";
