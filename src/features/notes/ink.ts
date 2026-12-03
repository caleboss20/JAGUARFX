/**
 * Handwriting ink for Notes: the maths, no React.
 *
 * How it stays smooth and true to your hand (what the good drawing apps do):
 *   1. Every point counts: we read the browser's "coalesced" pointer events,
 *      the in-between positions it usually throws away, so fast curves stay
 *      round instead of turning into corners. (MDN: PointerEvent.getCoalescedEvents)
 *   2. Real pressure: a stylus (Apple Pencil, Surface pen, Wacom) sends how
 *      hard you press, so lines thicken and thin like a real pen. Mouse and
 *      finger get gentle pressure from your speed instead.
 *   3. The stroke is drawn as a filled OUTLINE with perfect-freehand (MIT, by
 *      Steve Ruiz, the library behind tldraw's ink), not a wobbly polyline.
 *      `streamline` is kept low so the ink stays under your pen, not behind it.
 *   4. Strokes are vector (SVG), so they stay sharp at any zoom and in PDFs.
 */
import { getStroke, type StrokeOptions } from "perfect-freehand";

/** Width of the drawing in its own units; the height grows as you add space. */
export const INK_WIDTH = 1000;

export type InkTool = "pen" | "highlighter";

export type InkStroke = {
  tool: InkTool;
  color: string;
  /** Pen size in drawing units. */
  size: number;
  /** true = real stylus pressure in the points; false = simulated from speed. */
  pressure: boolean;
  /** [x, y, pressure] */
  points: [number, number, number][];
};

export function strokeOptions(s: Pick<InkStroke, "tool" | "size" | "pressure">): StrokeOptions {
  if (s.tool === "highlighter")
    return {
      size: s.size,
      thinning: 0,
      smoothing: 0.5,
      streamline: 0.35,
      simulatePressure: false,
      start: { cap: true },
      end: { cap: true },
    };
  return {
    size: s.size,
    thinning: s.pressure ? 0.6 : 0.4,
    smoothing: 0.55,
    streamline: 0.3, // low = the line stays right under your pen
    simulatePressure: !s.pressure,
    easing: (t) => Math.sin((t * Math.PI) / 2), // ease out: quick to reach full width
    start: { taper: 0, cap: true },
    end: { taper: s.pressure ? 0 : 8, cap: true },
  };
}

/** Outline points -> a smooth SVG path (quadratic curves through midpoints). */
export function outlineToPath(outline: number[][]): string {
  const n = outline.length;
  if (n < 2) return "";
  const r = (v: number) => Math.round(v * 10) / 10;
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${r(outline[0][0])},${r(outline[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % n];
    const m = mid(a, b);
    d += `Q${r(a[0])},${r(a[1])} ${r(m[0])},${r(m[1])}`;
  }
  return `${d}Z`;
}

export function strokePath(s: InkStroke, finished = true): string {
  return outlineToPath(getStroke(s.points, { ...strokeOptions(s), last: finished }));
}

/** Keep saved notes light: one decimal for positions, two for pressure. */
export function roundPoint(x: number, y: number, p: number): [number, number, number] {
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(p * 100) / 100];
}

/** Does the eraser (circle at x, y) touch this stroke? */
export function touches(s: InkStroke, x: number, y: number, radius: number): boolean {
  const reach = radius + s.size / 2;
  for (let i = 0; i < s.points.length; i++) {
    const [ax, ay] = s.points[i];
    const [bx, by] = s.points[i + 1] ?? s.points[i];
    // distance from (x, y) to the segment a-b
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    const px = ax + t * dx - x;
    const py = ay + t * dy - y;
    if (px * px + py * py <= reach * reach) return true;
  }
  return false;
}

/** The whole drawing as an SVG file (for downloads: PDF and Word). */
export function inkSvg(strokes: InkStroke[], height: number): string {
  const paths = strokes
    .map(
      (s) =>
        `<path d="${strokePath(s)}" fill="${s.color}"${s.tool === "highlighter" ? ' fill-opacity="0.35"' : ""}/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${INK_WIDTH} ${height}" width="${INK_WIDTH}" height="${height}">${paths}</svg>`;
}

export function parseStrokes(json: string | null | undefined): InkStroke[] {
  try {
    const v = JSON.parse(json ?? "[]") as InkStroke[];
    if (!Array.isArray(v)) return [];
    // Drop any broken points (a drawing that was off screen), and empty lines.
    const ok = (n: unknown) => typeof n === "number" && Number.isFinite(n);
    return v
      .map((s) => ({ ...s, points: (s.points ?? []).filter((p) => ok(p[0]) && ok(p[1])) }))
      .filter((s) => s.points.length > 0);
  } catch {
    return [];
  }
}

/** Screen position -> drawing units. The whole box maps across, top edge = 0. */
export function toInkPoint(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number },
): [number, number] {
  if (!(box.width > 0)) return [NaN, NaN]; // not on screen (hidden, zero size): no point
  const k = INK_WIDTH / box.width;
  return [(clientX - box.left) * k, (clientY - box.top) * k];
}

/**
 * What a pointer event does to the line.
 *
 *   hold mode (normal): press = start, move while pressed = draw, release = finish.
 *   click mode (for laptop touchpads): click = start, move = draw (no need to
 *     hold, so you can lift your finger and slide again when you reach the edge
 *     of the pad), click again = finish. Only the mouse/touchpad uses it; a pen
 *     or a finger on a touch screen always draws while touching.
 */
export type InkStep = "begin" | "add" | "finish" | "ignore";

export function inkStep(e: {
  type: "down" | "move" | "up";
  /** true while a line is being drawn */
  drawing: boolean;
  clickMode: boolean;
  pointerType: string;
  /** Pressed buttons, as PointerEvent.buttons (1 = main button). */
  buttons: number;
}): InkStep {
  const click = e.clickMode && e.pointerType === "mouse";
  const pressing = (e.buttons & 1) === 1;
  if (click) {
    if (e.type === "down") return e.drawing ? "finish" : "begin";
    if (e.type === "move") return e.drawing ? "add" : "ignore";
    return "ignore"; // lifting the finger does not end the line
  }
  if (e.type === "down") return "begin";
  if (e.type === "up") return e.drawing ? "finish" : "ignore";
  // move
  if (!pressing) return e.drawing ? "finish" : "ignore"; // missed the "up"
  return e.drawing ? "add" : "begin"; // browser dropped the line mid-drag: carry on
}

/**
 * Lift and carry on: a touchpad runs out of room, so you lift your finger,
 * put it back lower down and keep going. The pointer doesn't move while your
 * finger is off the pad, so the new line starts right where the last one
 * ended. If that happens quickly, it's the same line, so join them.
 */
export const JOIN_MS = 1500;
/** How close (drawing units, about 20px on screen) the restart must be. */
export const JOIN_DISTANCE = 24;

export function shouldJoin(
  last: { x: number; y: number; at: number; pointerType: string } | null,
  next: { x: number; y: number; at: number; pointerType: string },
): boolean {
  if (!last) return false;
  // A stylus or a finger on a touch screen can reach anywhere: no joining.
  if (last.pointerType !== "mouse" || next.pointerType !== "mouse") return false;
  if (next.at - last.at > JOIN_MS || next.at < last.at) return false;
  return Math.hypot(next.x - last.x, next.y - last.y) <= JOIN_DISTANCE;
}

/**
 * Endless paper: when you write near the bottom of the drawing, more paper is
 * added underneath straight away, so you never stop to press "More space".
 */
export const GROW_EDGE = 140;
export const GROW_STEP = 300;
export const MAX_INK_HEIGHT = 20_000;

export function grownHeight(height: number, y: number): number {
  if (!Number.isFinite(y) || y < height - GROW_EDGE) return height;
  return Math.min(
    MAX_INK_HEIGHT,
    height + GROW_STEP * Math.ceil((y - (height - GROW_EDGE) + 1) / GROW_STEP),
  );
}
