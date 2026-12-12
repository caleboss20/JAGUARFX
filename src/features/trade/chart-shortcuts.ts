/**
 * Keyboard shortcuts for drawing tools, the same keys TradingView uses, so
 * a trader's habits carry over. Alt + a letter picks a tool; Esc puts it
 * down; Ctrl+Z / Ctrl+Y undo and redo (trade-chart.tsx); Ctrl+C / Ctrl+V copy
 * a drawing (drawing-layer.tsx). Never while typing in a box.
 * Pure (chart-shortcuts.test.ts); the list also feeds the shortcut help.
 */
import type { DrawTool } from "./components/drawing-layer";

export const TOOL_SHORTCUTS: { key: string; tool: DrawTool; label: string }[] = [
  { key: "h", tool: "hline", label: "Horizontal line" },
  { key: "j", tool: "hray", label: "Horizontal ray" },
  { key: "v", tool: "vline", label: "Vertical line" },
  { key: "t", tool: "trend", label: "Trend line" },
  { key: "f", tool: "fib", label: "Fibonacci retracement" },
  { key: "r", tool: "rect", label: "Rectangle" },
  { key: "z", tool: "zone", label: "Demand zone" },
  { key: "m", tool: "measuredmove", label: "Move measurer" },
  { key: "p", tool: "pricerange", label: "Price range" },
];

/** The tool an Alt + letter press picks, or undefined. Uses e.code so it works on any keyboard layout. */
export function toolForKey(e: {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  code: string;
}): DrawTool | undefined {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return undefined;
  const letter = /^Key([A-Z])$/.exec(e.code)?.[1]?.toLowerCase();
  return TOOL_SHORTCUTS.find((s) => s.key === letter)?.tool;
}

/** Alt+B: the whiteboard on or off (hide the candles to draw your model). */
export const BOARD_SHORTCUT = "Alt+B";
export function isBoardKey(e: {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  code: string;
}): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyB";
}

/** "Alt+H" for the tool's tooltip, or "" when it has no shortcut. */
export function shortcutLabel(tool: string): string {
  const s = TOOL_SHORTCUTS.find((x) => x.tool === tool);
  return s ? `Alt+${s.key.toUpperCase()}` : "";
}
