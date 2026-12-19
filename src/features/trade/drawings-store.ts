"use client";
/**
 * Chart drawings (trend lines, horizontal lines, rectangles…), saved per
 * market in localStorage so they survive reloads and timeframe changes.
 *
 * Every point is stored as (time in UNIX seconds, price), never as pixels, so
 * a drawing stays glued to the same candles and prices when you zoom, scroll
 * or switch timeframe.
 *
 * Read with useDrawings(symbol) (useSyncExternalStore: server render and
 * hydration see an empty list, the saved list applies right after).
 */
import { marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import { prefChanged } from "./use-local-pref";
import { drewSomething, MAPPED_KEY, mappedToday, markMapped, readMapped } from "./structure-map";
import { parseStored } from "@/lib/stored";
import { useCallback, useSyncExternalStore } from "react";
import type { VelaDoc } from "@/features/charting/vela-drawings";

export type DrawingPoint = { time: number; price: number };

/** Look of a drawing, chosen in the style bar (missing = the default blue, 1.5px, solid). */
export type DrawingStyle = {
  color?: string;
  width?: number;
  dash?: "solid" | "dashed" | "dotted";
  /** Can't be moved or reshaped until unlocked (still selectable). */
  locked?: boolean;
  /** Text shown on the drawing (Settings > Text). */
  label?: string;
  /** Fib levels switched off in Settings. */
  hiddenLevels?: number[];
  /** Background fill switched off (fib bands, channels, shapes). */
  noFill?: boolean;
  /** Hidden from the chart (eye in the object tree); still listed there. */
  hidden?: boolean;
  /** Timeframes it shows on (Settings > Visibility); missing = every timeframe. */
  intervals?: string[];
};

/** Is this drawing shown on the chart at this timeframe? */
export function visibleOn(d: { hidden?: boolean; intervals?: string[] }, interval?: string) {
  if (d.hidden) return false;
  return !d.intervals || !interval || d.intervals.includes(interval);
}

/**
 * Which timeframes a drawing shows on, as a choice:
 *   "all"     every timeframe (missing `intervals`)
 *   "higher"  the timeframe it was drawn on and every longer one, so a 4h
 *             trend line stays off the 1m chart where it would look huge
 *   "only"    just the timeframe it was drawn on
 */
export type TimeframeChoice = "all" | "higher" | "only";
export const TIMEFRAME_CHOICES: readonly TimeframeChoice[] = ["all", "higher", "only"];

/** The `intervals` list for a choice, from the timeframe the drawing belongs to. */
export function intervalsFor(
  choice: TimeframeChoice,
  drawnOn: string | undefined,
): string[] | undefined {
  const all = TRADE_INTERVALS.map((i) => i.value as string);
  const at = drawnOn ? all.indexOf(drawnOn) : -1;
  if (choice === "all" || at < 0) return undefined;
  return choice === "only" ? [drawnOn!] : all.slice(at);
}

/** Which choice a drawing's `intervals` match on this chart's timeframe (null: a custom list). */
export function choiceOf(
  intervals: string[] | undefined,
  interval: string | undefined,
): TimeframeChoice | null {
  if (!intervals) return "all";
  for (const c of ["higher", "only"] as const) {
    const want = intervalsFor(c, interval);
    if (want && want.length === intervals.length && want.every((v) => intervals.includes(v)))
      return c;
  }
  return null;
}

/** Short label for a drawing's timeframes: "All", "4h+", "4h only", or "Custom". */
export function timeframesLabel(intervals: string[] | undefined): string {
  if (!intervals) return "All";
  const all = TRADE_INTERVALS.map((i) => i.value as string);
  const label = (v: string) => TRADE_INTERVALS.find((i) => i.value === v)?.label ?? v;
  const sorted = all.filter((v) => intervals.includes(v));
  if (!sorted.length) return "None";
  if (sorted.length === 1) return `${label(sorted[0])} only`;
  const from = all.indexOf(sorted[0]);
  if (sorted.every((v, i) => v === all[from + i]) && from + sorted.length === all.length)
    return `${label(sorted[0])}+`;
  return "Custom";
}

/** Where new drawings show (a preference); "all" until you choose otherwise. */
export const NEW_DRAWING_TIMEFRAMES_PREF = "jaguar-new-drawing-timeframes";

export type Drawing =
  /** Two-point lines: trend, ray (extends past b), extended (both ways), info line, trend angle. */
  (
    | {
        id: string;
        type: "trend" | "ray" | "extended" | "infoline" | "angle";
        a: DrawingPoint;
        b: DrawingPoint;
      }
    | { id: string; type: "hline"; a: DrawingPoint }
    /**
     * Three-click tools: channels (a-b main line, c sets the other side) and
     * pitchforks (a = pivot, b and c = the two swings).
     */
    | {
        id: string;
        type:
          | "channel"
          | "flat"
          | "disjoint"
          | "pitchfork"
          | "schiff"
          | "mschiff"
          | "fibext"
          | "fibchannel"
          | "sector"
          | "triangle"
          | "curve"
          | "rotrect"
          | "arc";
        a: DrawingPoint;
        b: DrawingPoint;
        c: DrawingPoint;
      }
    /** Regression trend: best-fit line through the closes from a to b, with a ±2 std-dev band. */
    | { id: string; type: "regression"; a: DrawingPoint; b: DrawingPoint }
    /** One-click lines: horizontal ray (from a to the right), vertical line, crossline. */
    | { id: string; type: "hray" | "vline" | "cross"; a: DrawingPoint }
    /** A text note anchored at a time + price. */
    | { id: string; type: "text"; a: DrawingPoint; text: string }
    | { id: string; type: "rect"; a: DrawingPoint; b: DrawingPoint }
    /** Fibonacci retracement: `a` = swing start (level 1), `b` = swing end (level 0). */
    | { id: string; type: "fib"; a: DrawingPoint; b: DrawingPoint }
    /**
     * Forecasting and measuring: price / date / date-and-price ranges, a position
     * forecast arrow, ghost candles from a to b, and a volume profile of the bars
     * between a and b.
     */
    | {
        id: string;
        /** measuredmove: a swing measured from a to b; drag it to a new swing to see where the same move ends. */
        type:
          | "pricerange"
          | "daterange"
          | "dprange"
          | "measuredmove"
          | "forecast"
          | "ghost"
          | "vprofile";
        a: DrawingPoint;
        b: DrawingPoint;
      }
    /** Shapes from two points: arrow line, circle (centre a, edge b), ellipse (box a-b). */
    | {
        id: string;
        type: "arrow" | "arrowmarker" | "circle" | "ellipse";
        a: DrawingPoint;
        b: DrawingPoint;
      }
    /** Callout: a pointer at `a`, a text box at `b`. Price note: `a`'s price shown at `b`. */
    | { id: string; type: "callout"; a: DrawingPoint; b: DrawingPoint; text: string }
    | { id: string; type: "pricenote"; a: DrawingPoint; b: DrawingPoint }
    /** One-click marks: arrow up / down, flag, price label. */
    | { id: string; type: "arrowup" | "arrowdown" | "flag" | "pricelabel"; a: DrawingPoint }
    /** An emoji sticker stuck on the chart at `a`. */
    | { id: string; type: "emoji"; a: DrawingPoint; text: string }
    /** A pinned note: a dot at `a` with a text bubble. */
    | { id: string; type: "note"; a: DrawingPoint; text: string }
    /** Freehand brush / highlighter, and a click-by-click path (`a` = first point). */
    | {
        id: string;
        type: "brush" | "highlighter" | "path" | "polyline";
        a: DrawingPoint;
        points: DrawingPoint[];
      }
    /**
     * Chart patterns, drawn click by click through a fixed number of swing
     * points (see PATTERN_POINTS): harmonic XABCD and ABCD, head and
     * shoulders, triangle, three drives, and Elliott waves.
     */
    | { id: string; type: PatternType; a: DrawingPoint; points: DrawingPoint[] }
    /** Gann tools from two points: box, square (grid + arcs) and fan (angles from a). */
    | { id: string; type: "gannbox" | "gannsquare" | "gannfan"; a: DrawingPoint; b: DrawingPoint }
    /** One-click anchors: VWAP and volume profile from `a` to the latest candle. */
    | { id: string; type: "vwap" | "avprofile"; a: DrawingPoint }
    /**
     * Bars pattern: a copy of some candles, stored as [open, high, low, close]
     * ratios to the first open, drawn from `a` (a.price = the copy's first open).
     */
    | { id: string; type: "barspattern"; a: DrawingPoint; b: DrawingPoint; pattern: number[][] }
    /**
     * More two-point Fibonacci tools: time zones (vertical lines at 1, 2, 3, 5, 8...
     * times the a-b distance), speed fan (rays from a), circles (centred on a)
     * and arcs (centred on b).
     */
    | {
        id: string;
        type: "fibtime" | "fibfan" | "fibcircle" | "fibarc";
        a: DrawingPoint;
        b: DrawingPoint;
      }
    /**
     * Zones: a box from `a` to `b`. "supply" = faint red, "zone" = demand, ash
     * grey; either colour can be changed. `extend`: stretch to the chart's right
     * edge (zones drawn before 11 Dec 2026 have none and keep stretching).
     */
    | { id: string; type: "zone" | "supply"; a: DrawingPoint; b: DrawingPoint; extend?: boolean }
    /** Premium / discount: a swing range split in two at its 50% (equilibrium). */
    | { id: string; type: "pd"; a: DrawingPoint; b: DrawingPoint }
    /**
     * Long / short position box (TradingView's position tool): `a` = entry
     * (start time + entry price), `b.time` = right edge, plus stop and target prices.
     */
    | {
        id: string;
        type: "long" | "short";
        a: DrawingPoint;
        b: DrawingPoint;
        sl: number;
        tp: number;
      }
    /** Drawn with one of Vela's tools: its record, kept whole (see charting/vela-drawings.ts). */
    | { id: string; type: "vela"; a: DrawingPoint; doc: VelaDoc }
  ) &
    DrawingStyle;

export type VelaDrawing = Extract<Drawing, { type: "vela" }>;

export type DrawingType = Drawing["type"];

export type PatternType =
  "xabcd" | "abcd" | "hs" | "tripattern" | "threedrives" | "elliott5" | "elliottabc" | "elliottwxy";

/** How many clicks each pattern takes, and the label at each point ("" = none). */
export const PATTERN_POINTS: Record<PatternType, string[]> = {
  xabcd: ["X", "A", "B", "C", "D"],
  abcd: ["A", "B", "C", "D"],
  hs: ["", "Left shoulder", "", "Head", "", "Right shoulder", ""],
  tripattern: ["A", "B", "C", "D"],
  threedrives: ["", "Drive 1", "", "Drive 2", "", "Drive 3", ""],
  elliott5: ["0", "(1)", "(2)", "(3)", "(4)", "(5)"],
  elliottabc: ["0", "(A)", "(B)", "(C)"],
  elliottwxy: ["0", "(W)", "(X)", "(Y)"],
};
export const isPattern = (type: string): type is PatternType => type in PATTERN_POINTS;

const KEY = (symbol: string) => `jaguar-drawings-${symbol}`;
const EMPTY: Drawing[] = [];
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; list: Drawing[] }>();
const memory = new Map<string, string>(); // for charts only looked at, and if storage is blocked

/** Drawings that are only looked at (a corrected chart of a class) never reach the storage. */
const isOnlyViewed = (symbol: string) => symbol.startsWith("view:");

function readRaw(symbol: string): string | null {
  if (isOnlyViewed(symbol)) return memory.get(symbol) ?? null;
  try {
    return localStorage.getItem(KEY(symbol));
  } catch {
    return memory.get(symbol) ?? null;
  }
}

/** Parsed list, cached by raw string so React gets a stable snapshot. */
function getList(symbol: string): Drawing[] {
  const raw = readRaw(symbol);
  const hit = cache.get(symbol);
  if (hit && hit.raw === raw) return hit.list;
  let list: Drawing[] = EMPTY;
  try {
    list = raw ? (JSON.parse(raw) as Drawing[]) : EMPTY;
  } catch {
    list = EMPTY;
  }
  cache.set(symbol, { raw, list });
  return list;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Current drawings for a market (non-React read). */
export function getDrawings(symbol: string): Drawing[] {
  return getList(symbol);
}

function writeRaw(symbol: string, raw: string) {
  try {
    if (isOnlyViewed(symbol)) memory.set(symbol, raw);
    else localStorage.setItem(KEY(symbol), raw);
  } catch {
    memory.set(symbol, raw);
  }
  listeners.forEach((l) => l());
}

// ---- Undo / redo (per market, for this visit) ----
// Every save remembers the list it replaced. Rapid saves (typing a label,
// ticking several fib levels) within HISTORY_MERGE_MS count as one step.
const HISTORY_LIMIT = 100;
const HISTORY_MERGE_MS = 600;
const undoStacks = new Map<string, string[]>();
const redoStacks = new Map<string, string[]>();
const lastPush = new Map<string, number>();
const stack = (m: Map<string, string[]>, symbol: string) => {
  let s = m.get(symbol);
  if (!s) m.set(symbol, (s = []));
  return s;
};

export function saveDrawings(symbol: string, list: Drawing[]) {
  const raw = JSON.stringify(list);
  const before = readRaw(symbol) ?? "[]";
  if (raw === before) return;
  const now = Date.now();
  const last = lastPush.get(symbol);
  // A new undo step, unless this save follows the previous one very closely.
  if (last === undefined || now - last > HISTORY_MERGE_MS) {
    const undo = stack(undoStacks, symbol);
    undo.push(before);
    if (undo.length > HISTORY_LIMIT) undo.shift();
  }
  lastPush.set(symbol, now);
  redoStacks.set(symbol, []);
  writeRaw(symbol, raw);
  noteMapped(symbol, before, list, now);
}

/**
 * "Map before you trade" (structure-map.ts): a new drawing on a market means
 * you've mapped it today. Undo and redo don't count, only something you drew.
 */
function noteMapped(symbol: string, beforeRaw: string, list: Drawing[], now: number) {
  try {
    const before = new Set(
      parseStored<{ id?: unknown }[]>(beforeRaw, []).map((d) => String(d?.id ?? "")),
    );
    // A mentor's drawings on a student's trade are kept under that trade, not a market.
    if (!marketInfo(symbol) || !drewSomething(before, list)) return;
    const mapped = readMapped(localStorage.getItem(MAPPED_KEY));
    if (mappedToday(mapped, symbol, now)) return;
    localStorage.setItem(MAPPED_KEY, JSON.stringify(markMapped(mapped, symbol, now)));
    prefChanged(MAPPED_KEY);
  } catch {
    // Storage blocked: the lock simply stays until you can draw again.
  }
}

/** Step back one change. Returns false when there's nothing to undo. */
export function undoDrawings(symbol: string): boolean {
  const prev = stack(undoStacks, symbol).pop();
  if (prev === undefined) return false;
  stack(redoStacks, symbol).push(readRaw(symbol) ?? "[]");
  lastPush.delete(symbol); // the next save always starts a fresh step
  writeRaw(symbol, prev);
  return true;
}

/** Re-apply the last undone change. Returns false when there's nothing to redo. */
export function redoDrawings(symbol: string): boolean {
  const next = stack(redoStacks, symbol).pop();
  if (next === undefined) return false;
  stack(undoStacks, symbol).push(readRaw(symbol) ?? "[]");
  lastPush.delete(symbol); // the next save always starts a fresh step
  writeRaw(symbol, next);
  return true;
}

/** Whether undo / redo have anything to do (re-renders when that changes). */
export function useDrawingHistory(symbol: string): { canUndo: boolean; canRedo: boolean } {
  const key = useSyncExternalStore(
    subscribe,
    () =>
      `${(undoStacks.get(symbol)?.length ?? 0) > 0}|${(redoStacks.get(symbol)?.length ?? 0) > 0}`,
    () => "false|false",
  );
  const [u, r] = key.split("|");
  return { canUndo: u === "true", canRedo: r === "true" };
}

export function useDrawings(symbol: string): [Drawing[], (list: Drawing[]) => void] {
  const list = useSyncExternalStore(
    subscribe,
    () => getList(symbol),
    () => EMPTY,
  );
  const set = useCallback((next: Drawing[]) => saveDrawings(symbol, next), [symbol]);
  return [list, set];
}

export const newDrawingId = () => Math.random().toString(36).slice(2, 10);

// ---- Copy / paste: a drawing copied on one chart can be pasted on any chart ----
const CLIP_KEY = "jaguar-drawing-clipboard";

/** Remember a drawing to paste later (on this chart or another market's). */
export function copyDrawing(symbol: string, d: Drawing) {
  const raw = JSON.stringify({ from: symbol, drawing: d });
  try {
    localStorage.setItem(CLIP_KEY, raw);
  } catch {
    memory.set(CLIP_KEY, raw);
  }
}

/** The drawing you copied last, if any. */
export function copiedDrawing(): { from: string; drawing: Drawing } | null {
  let raw: string | null | undefined;
  try {
    raw = localStorage.getItem(CLIP_KEY);
  } catch {
    raw = memory.get(CLIP_KEY);
  }
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * A copy of `d` moved so its first point lands at `at`. Prices scale by the
 * ratio of the two prices, so a drawing copied from BTC keeps its shape on
 * EUR/USD (a line 1% tall stays 1% tall).
 */
export function placeCopy(d: Drawing, at: DrawingPoint): Drawing {
  return { ...movedDrawing(d, at), id: newDrawingId(), locked: false, hidden: false } as Drawing;
}

/**
 * `d` itself (same id) moved so its first point lands at `at`: the arrow
 * keys use it to nudge the selected drawing (drawing-layer.tsx), and
 * placeCopy to place a copy. Prices scale by the ratio, as in placeCopy.
 */
export function movedDrawing(d: Drawing, at: DrawingPoint): Drawing {
  const dt = at.time - d.a.time;
  const k = d.a.price > 0 && at.price > 0 ? at.price / d.a.price : 1;
  const move = (p: DrawingPoint): DrawingPoint => ({ time: p.time + dt, price: p.price * k });
  const src = d as Drawing & {
    b?: DrawingPoint;
    c?: DrawingPoint;
    points?: DrawingPoint[];
    sl?: number;
    tp?: number;
  };
  const out: Record<string, unknown> = { ...src, a: move(src.a) };
  if (src.b) out.b = move(src.b);
  if (src.c) out.c = move(src.c);
  if (src.points) out.points = src.points.map(move);
  if (src.sl !== undefined) out.sl = src.sl * k;
  if (src.tp !== undefined) out.tp = src.tp * k;
  if (d.type === "vela")
    out.doc = {
      ...d.doc,
      anchors: d.doc.anchors.map((p) => ({ ...p, time: p.time + dt * 1000, price: p.price * k })),
    };
  return out as Drawing;
}
