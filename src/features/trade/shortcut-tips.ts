/**
 * Learn the keyboard shortcuts as you go, for beginners who don't know which
 * keys exist. When you click the same button a few times (Reset view, the
 * trend line tool, the 15m chip...), a short note says once: "Faster next
 * time: Alt+R". Each tip shows once, never again, and the Ctrl+/ list has a
 * switch to turn them all off (advise, never force).
 *
 * The rules are pure (`noteClick`, tested in shortcut-tips.test.ts); the small
 * store at the bottom keeps the counts under `jaguar-shortcut-tips` and shows
 * the note through the engine's toasts.
 */
import { parseStored } from "@/lib/stored";
import { shortcutLabel } from "./chart-shortcuts";

/** Clicks on the same button before its tip shows. */
export const TIP_AFTER_CLICKS = 3;

export const SHORTCUT_TIPS_PREF = "jaguar-shortcut-tips";

/** What each tip teaches. Tools ("tool:trend") take their key from chart-shortcuts.ts. */
const TIPS: Record<string, { keys: string; does: string }> = {
  reset: { keys: "Alt+R", does: "resets the chart" },
  fullscreen: { keys: "Alt+Enter", does: "goes fullscreen" },
  zoom: { keys: "Ctrl+↑ and Ctrl+↓", does: "zoom in and out" },
  picture: { keys: "Alt+S", does: "copies a picture of the chart, ready to paste" },
  hideDrawings: { keys: "Ctrl+Alt+H", does: "hides or shows your drawings" },
  board: { keys: "Alt+B", does: "switches the board on and off" },
  indicators: { keys: "/", does: "opens the indicators" },
  layouts: { keys: ".", does: "opens your saved layouts (Ctrl+S saves one)" },
  interval: { keys: "type 15 then Enter", does: "switches to 15 minutes (any number works)" },
  buy: { keys: "Shift+B", does: "gets a buy ready" },
  sell: { keys: "Shift+S", does: "gets a sell ready" },
};

export type TipState = { counts: Record<string, number>; shown: string[]; off: boolean };

export function readTips(raw: string): TipState {
  const v = parseStored<Partial<Record<keyof TipState, unknown>>>(raw, {});
  const counts: Record<string, number> = {};
  if (v.counts && typeof v.counts === "object")
    for (const [k, n] of Object.entries(v.counts as Record<string, unknown>))
      if (typeof n === "number" && Number.isFinite(n) && n > 0) counts[k] = n;
  const shown = Array.isArray(v.shown) ? v.shown.filter((s) => typeof s === "string") : [];
  return { counts, shown, off: v.off === true };
}

/** The tip for an action ("reset", "tool:trend"...), or null if it has none. */
export function tipFor(action: string): { keys: string; does: string } | null {
  if (action.startsWith("tool:")) {
    const keys = shortcutLabel(action.slice(5));
    return keys ? { keys, does: "picks this tool" } : null;
  }
  return TIPS[action] ?? null;
}

/**
 * One more click on `action`: the new state, and the tip to show now (only on
 * the click that reaches TIP_AFTER_CLICKS, once per action, never when off).
 */
export function noteClick(
  state: TipState,
  action: string,
): { state: TipState; tip: { keys: string; does: string } | null } {
  const tip = tipFor(action);
  if (state.off || !tip || state.shown.includes(action)) return { state, tip: null };
  const count = (state.counts[action] ?? 0) + 1;
  if (count < TIP_AFTER_CLICKS)
    return { state: { ...state, counts: { ...state.counts, [action]: count } }, tip: null };
  const counts = { ...state.counts };
  delete counts[action];
  return { state: { ...state, counts, shown: [...state.shown, action] }, tip };
}
