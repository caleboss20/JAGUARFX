/**
 * Every keyboard shortcut on the Trade screen, the same keys TradingView
 * uses, so a trader's habits carry over (TradingView's official list:
 * tradingview.com/charting-library-docs, "Keyboard shortcuts"). A few extras
 * are Jaguar's own and marked so (`jaguar: true`).
 *
 * Pure: `chartCommandForKey` and `workspaceCommandForKey` turn a key press
 * into a named command; the components only carry the commands out
 * (use-chart-keys.ts, trade-workspace.tsx). `SHORTCUT_GROUPS` is built from
 * the same tables, so the Ctrl+/ list (shortcuts-help.tsx) can never show a
 * key that doesn't work. Tested in chart-shortcuts.test.ts.
 *
 * Keys are matched by `e.code` (the physical key) for Alt combinations, so
 * they work on any keyboard layout, and by `e.key` for typed characters.
 * Nothing here runs while you type in a box (see `isTypingTarget`).
 */
import { intervalSpec, normalizeInterval } from "@/features/market/symbols";
import type { DrawTool } from "./components/drawing-layer";

/** The parts of a KeyboardEvent the shortcuts read. */
export type KeyPress = {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  code: string;
  key: string;
};

// ---------------------------------------------------------------------------
// Drawing tools: Alt + a letter
// ---------------------------------------------------------------------------

type ToolShortcut = {
  /** The letter, lowercase. */
  key: string;
  /** Alt+Shift+letter instead of Alt+letter. */
  shift?: boolean;
  tool: DrawTool;
  label: string;
  /** Jaguar's own: TradingView has no key for it. */
  jaguar?: boolean;
};

export const TOOL_SHORTCUTS: ToolShortcut[] = [
  { key: "t", tool: "trend", label: "Trend line" },
  { key: "h", tool: "hline", label: "Horizontal line" },
  { key: "j", tool: "hray", label: "Horizontal ray" },
  { key: "v", tool: "vline", label: "Vertical line" },
  { key: "c", tool: "cross", label: "Cross line" },
  { key: "f", tool: "fib", label: "Fibonacci retracement" },
  { key: "r", shift: true, tool: "rect", label: "Rectangle" },
  { key: "z", tool: "zone", label: "Demand zone", jaguar: true },
  { key: "m", tool: "measuredmove", label: "Move measurer", jaguar: true },
  { key: "p", shift: true, tool: "pricerange", label: "Price range", jaguar: true },
];

const onlyAlt = (e: KeyPress, shift = false) =>
  e.altKey && !e.ctrlKey && !e.metaKey && e.shiftKey === shift;

const letterOf = (code: string) => /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase();

/** The tool an Alt (or Alt+Shift) + letter press picks, or undefined. */
export function toolForKey(e: Omit<KeyPress, "key">): DrawTool | undefined {
  if (!e.altKey || e.ctrlKey || e.metaKey) return undefined;
  const letter = letterOf(e.code);
  return TOOL_SHORTCUTS.find((s) => s.key === letter && !!s.shift === e.shiftKey)?.tool;
}

const toolKeys = (s: ToolShortcut) => `Alt+${s.shift ? "Shift+" : ""}${s.key.toUpperCase()}`;

/** "Alt+H" for the tool's tooltip, or "" when it has no shortcut. */
export function shortcutLabel(tool: string): string {
  const s = TOOL_SHORTCUTS.find((x) => x.tool === tool);
  return s ? toolKeys(s) : "";
}

/**
 * Alt+K: keep drawing on or off. While on, a tool stays picked after each
 * drawing, so you can mark level after level; Esc puts it down. Jaguar's own
 * key (TradingView's "Stay in drawing mode" has none by default).
 */
export const KEEP_DRAWING_SHORTCUT = "Alt+K";

/** Alt+B: the whiteboard on or off (hide the candles to draw your model). Jaguar's own. */
export const BOARD_SHORTCUT = "Alt+B";
export function isBoardKey(e: Omit<KeyPress, "key">): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyB";
}

// ---------------------------------------------------------------------------
// The chart: what the active chart does with a key
// ---------------------------------------------------------------------------

export type ChartCommand =
  | { type: "tool"; tool: DrawTool }
  | { type: "board" }
  | { type: "keepDrawing" }
  | { type: "reset" }
  | { type: "invert" }
  | { type: "log" }
  | { type: "percent" }
  | { type: "snapshot" }
  | { type: "goToDate" }
  | { type: "hideDrawings" }
  | { type: "fullscreen" }
  | { type: "indicators" }
  | { type: "help" }
  /** Move the chart by whole candles (negative = back in time). */
  | { type: "pan"; bars: number }
  /** Move the chart by a part of the screen. */
  | { type: "panFar"; direction: 1 | -1 }
  | { type: "zoom"; direction: 1 | -1 }
  /** Start typing a timeframe ("" for the comma, which opens the box empty). */
  | { type: "interval"; text: string };

/** Alt + letter commands that aren't drawing tools. */
const ALT_COMMANDS: Record<string, ChartCommand> = {
  KeyR: { type: "reset" },
  KeyI: { type: "invert" },
  KeyL: { type: "log" },
  KeyP: { type: "percent" },
  KeyS: { type: "snapshot" },
  KeyG: { type: "goToDate" },
  KeyB: { type: "board" },
  KeyK: { type: "keepDrawing" },
};

/**
 * What the active chart does with a key, or null. `drawingSelected`: the
 * arrow keys then move that drawing (drawing-layer.tsx), not the chart.
 */
export function chartCommandForKey(
  e: KeyPress,
  { drawingSelected = false }: { drawingSelected?: boolean } = {},
): ChartCommand | null {
  const ctrl = e.ctrlKey || e.metaKey; // Cmd on a Mac, like TradingView
  if (ctrl && e.altKey && !e.shiftKey && e.code === "KeyH") return { type: "hideDrawings" };
  if (ctrl && !e.altKey && (e.key === "/" || e.code === "Slash")) return { type: "help" };
  if (ctrl && !e.altKey && !e.shiftKey) {
    if (e.key === "ArrowUp") return { type: "zoom", direction: 1 };
    if (e.key === "ArrowDown") return { type: "zoom", direction: -1 };
    if (e.key === "ArrowLeft") return { type: "panFar", direction: -1 };
    if (e.key === "ArrowRight") return { type: "panFar", direction: 1 };
    return null;
  }
  if (e.altKey && !ctrl) {
    if (!e.shiftKey && e.key === "Enter") return { type: "fullscreen" };
    const tool = toolForKey(e);
    if (tool) return { type: "tool", tool };
    return onlyAlt(e) ? (ALT_COMMANDS[e.code] ?? null) : null;
  }
  if (ctrl || e.altKey) return null;
  if (!e.shiftKey && !drawingSelected) {
    if (e.key === "ArrowLeft") return { type: "pan", bars: -1 };
    if (e.key === "ArrowRight") return { type: "pan", bars: 1 };
  }
  if (e.key === "/") return { type: "indicators" };
  if (/^[0-9]$/.test(e.key)) return { type: "interval", text: e.key };
  if (e.key === ",") return { type: "interval", text: "" };
  return null;
}

// ---------------------------------------------------------------------------
// The Trade screen around the chart: orders and the watchlist
// ---------------------------------------------------------------------------

export type WorkspaceCommand =
  /** Get a buy or sell ready, like the chart's BUY and SELL buttons: nothing is sent until you place it. */
  { type: "order"; side: "buy" | "sell"; kind: "market" | "limit" } | { type: "watchlistAdd" };

export function workspaceCommandForKey(e: KeyPress): WorkspaceCommand | null {
  if (e.ctrlKey || e.metaKey || !e.shiftKey) {
    return onlyAlt(e) && e.code === "KeyW" ? { type: "watchlistAdd" } : null;
  }
  const side = e.code === "KeyB" ? "buy" : e.code === "KeyS" ? "sell" : null;
  if (!side) return null;
  return { type: "order", side, kind: e.altKey ? "limit" : "market" };
}

/** Saved layouts (saved-layouts.tsx): "." opens the list, Ctrl+S saves. */
export function layoutCommandForKey(e: KeyPress): "open" | "save" | null {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && !e.altKey && !e.shiftKey && e.code === "KeyS") return "save";
  if (!ctrl && !e.altKey && e.key === ".") return "open";
  return null;
}

/** The watchlist, while it has focus: ↓ or Space next, ↑ or Shift+Space previous. */
export function watchlistStep(e: KeyPress): 1 | -1 | 0 {
  if (e.ctrlKey || e.metaKey || e.altKey) return 0;
  if (e.key === "ArrowDown" || (e.key === " " && !e.shiftKey)) return 1;
  if (e.key === "ArrowUp" || (e.key === " " && e.shiftKey)) return -1;
  return 0;
}

// ---------------------------------------------------------------------------
// Typing a timeframe: "15" Enter is 15 minutes, like TradingView
// ---------------------------------------------------------------------------

const MINUTES_IN_DAY = 1440;
const MINUTES_IN_HOUR = 60;

/**
 * A typed timeframe as one of ours, or null. Like TradingView: a plain number
 * is minutes ("60" is 1 hour, "240" is 4 hours), then S, H, D, W for seconds,
 * hours, days, weeks and capital M for months ("3M"). A small "m" is minutes,
 * which is what beginners mean.
 */
export function typedInterval(text: string): string | null {
  const t = text.trim();
  const minutes = /^(\d{1,5})$/.exec(t);
  if (minutes) {
    const n = Number(minutes[1]);
    if (n < 1) return null;
    const value =
      n % MINUTES_IN_DAY === 0
        ? `${n / MINUTES_IN_DAY}d`
        : n % MINUTES_IN_HOUR === 0
          ? `${n / MINUTES_IN_HOUR}h`
          : `${n}m`;
    return normalizeInterval(value);
  }
  const unit = /^(\d{0,4})([smhdwSHDWM])$/.exec(t);
  if (!unit) return null;
  const n = unit[1] === "" ? 1 : Number(unit[1]);
  if (n < 1) return null;
  const u = unit[2] === "M" ? "M" : unit[2].toLowerCase();
  return normalizeInterval(`${n}${u}`);
}

/** Why a typed timeframe can't be used on this chart, or null when it can. */
export function intervalProblem(
  text: string,
  { forex, allowCustom }: { forex: boolean; allowCustom: boolean },
): string | null {
  const value = typedInterval(text);
  if (!value) return `"${text}" isn't a timeframe. Try 15, 60, 4H, 1D or 1W.`;
  const spec = intervalSpec(value)!;
  if (forex && spec.cryptoOnly) return "Forex charts start at 1 minute.";
  if (!allowCustom && spec.custom) return "Backtests use the standard timeframes (5, 15, 60...).";
  return null;
}

// ---------------------------------------------------------------------------
// The list behind Ctrl+/
// ---------------------------------------------------------------------------

export type ShortcutRow = { keys: string; action: string; jaguar?: boolean };
export type ShortcutGroup = { title: string; rows: ShortcutRow[] };

/** New here? The few keys worth learning first, shown at the top of the Ctrl+/ list. */
export const STARTER_SHORTCUTS: ShortcutRow[] = [
  { keys: "Alt+H", action: "Horizontal line: mark support and resistance" },
  { keys: "Alt+T", action: "Trend line" },
  { keys: "Esc", action: "Put the tool down" },
  {
    keys: KEEP_DRAWING_SHORTCUT,
    action: "Keep drawing: the tool stays on for the next line",
    jaguar: true,
  },
  { keys: "Delete", action: "Remove the selected drawing" },
  { keys: "Ctrl+Z", action: "Undo" },
  { keys: "15 then Enter", action: "15-minute chart (any number works)" },
];

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Chart",
    rows: [
      { keys: "Ctrl+K", action: "Search markets" },
      { keys: "Start typing a name", action: "Change market" },
      { keys: "A number, or ,", action: "Change timeframe (15 = 15 minutes, 4H, 1D)" },
      { keys: "/", action: "Indicators" },
      { keys: ".", action: "Open saved layouts" },
      { keys: "Ctrl+S", action: "Save this layout" },
      { keys: "Ctrl+Z / Ctrl+Y", action: "Undo / redo a drawing change" },
      { keys: "← / →", action: "Move the chart one candle" },
      { keys: "Ctrl+← / Ctrl+→", action: "Move the chart further" },
      { keys: "Ctrl+↑ / Ctrl+↓", action: "Zoom in / out" },
      { keys: "Alt+G", action: "Go to a date" },
      { keys: "Alt+S", action: "Copy a picture of the chart" },
      { keys: "Alt+R", action: "Reset the chart" },
      { keys: "Alt+I", action: "Invert the price scale" },
      { keys: "Alt+L", action: "Logarithmic price scale" },
      { keys: "Alt+P", action: "Percent price scale" },
      { keys: "Alt+Enter", action: "Fullscreen" },
      { keys: BOARD_SHORTCUT, action: "Board: hide the candles to draw", jaguar: true },
      { keys: "Ctrl+/", action: "This list" },
    ],
  },
  {
    title: "Drawings",
    rows: [
      ...TOOL_SHORTCUTS.map((s) => ({ keys: toolKeys(s), action: s.label, jaguar: s.jaguar })),
      { keys: "Ctrl+C / Ctrl+V", action: "Copy / paste the selected drawing" },
      { keys: "Ctrl+Alt+H", action: "Hide or show all drawings" },
      { keys: "← → ↑ ↓", action: "Move the selected drawing" },
      { keys: "Delete", action: "Remove the selected drawing" },
      {
        keys: KEEP_DRAWING_SHORTCUT,
        action: "Keep drawing on or off: the tool stays on after each drawing",
        jaguar: true,
      },
      { keys: "Enter", action: "Finish a path" },
      { keys: "Esc", action: "Put the tool down" },
    ],
  },
  {
    title: "Watchlist (click it first)",
    rows: [
      { keys: "↓ or Space", action: "Next market" },
      { keys: "↑ or Shift+Space", action: "Previous market" },
      { keys: "Alt+W", action: "Add this market to the watchlist" },
    ],
  },
  {
    title: "Trading (nothing is sent until you place it)",
    rows: [
      { keys: "Shift+B", action: "Get a market buy ready" },
      { keys: "Shift+S", action: "Get a market sell ready" },
      { keys: "Shift+Alt+B", action: "Get a limit buy ready" },
      { keys: "Shift+Alt+S", action: "Get a limit sell ready" },
    ],
  },
];

/** Shortcuts never fire while you type in a box, or inside an open dialog's fields. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as Element | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable='true']");
}
