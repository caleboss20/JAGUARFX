/**
 * Moving the chart from the keyboard (chart-shortcuts.ts): the arrow keys,
 * zooming with Ctrl+↑ / ↓, and Alt+G "go to a date". Works in candle numbers
 * (0 = the oldest candle loaded), the same range the chart's time scale
 * reads and sets (chart-api.ts `getVisibleLogicalRange`). Pure; tested in
 * chart-view.test.ts.
 */
import type { LogicalRange } from "@/features/charting/chart-api";

/** Ctrl+← / → moves the chart by this share of the candles on screen. */
export const PAN_FAR_SHARE = 0.25;
/** Each Ctrl+↑ shows this many times fewer candles (Ctrl+↓ this many times more). */
export const ZOOM_STEP = 1.25;
/** Never zoom in past this many candles on screen: the candles would be too wide to read. */
export const MIN_VISIBLE_CANDLES = 10;
/** Never zoom out past this many: the chart would turn into a smear. */
export const MAX_VISIBLE_CANDLES = 5000;
/** How many candles "go to a date" shows, the chosen one in the middle. */
export const GO_TO_DATE_CANDLES = 120;

const width = (r: LogicalRange) => r.to - r.from;

/** The range moved by `bars` candles (negative = back in time), same zoom. */
export function panRange(r: LogicalRange, bars: number): LogicalRange {
  return { from: r.from + bars, to: r.to + bars };
}

/** The range moved by a part of the screen, like TradingView's Ctrl+← / →. */
export function panFarRange(r: LogicalRange, direction: 1 | -1): LogicalRange {
  return panRange(r, direction * Math.max(1, Math.round(width(r) * PAN_FAR_SHARE)));
}

/**
 * Zoomed in (1) or out (-1), keeping the right edge where it is: the newest
 * candles stay in view, as on TradingView.
 */
export function zoomRange(r: LogicalRange, direction: 1 | -1): LogicalRange {
  const next = direction === 1 ? width(r) / ZOOM_STEP : width(r) * ZOOM_STEP;
  const clamped = Math.min(MAX_VISIBLE_CANDLES, Math.max(MIN_VISIBLE_CANDLES, next));
  return { from: r.to - clamped, to: r.to };
}

export type DateJump =
  | { ok: true; range: LogicalRange }
  | { ok: false; reason: "before" | "after" | "empty"; firstTime?: number };

/**
 * The range that puts the candle at `timeSec` in the middle of the screen.
 * `times`: every loaded candle's open time in seconds, oldest first. A date
 * before the first loaded candle, or after the last, can't be shown: the
 * caller says so instead of guessing.
 */
export function rangeForDate(times: readonly number[], timeSec: number): DateJump {
  if (times.length === 0) return { ok: false, reason: "empty" };
  if (timeSec < times[0]) return { ok: false, reason: "before", firstTime: times[0] };
  if (timeSec > times[times.length - 1] + candleGap(times)) return { ok: false, reason: "after" };
  // The last candle that opened at or before the date.
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (times[mid] <= timeSec) lo = mid;
    else hi = mid - 1;
  }
  const half = GO_TO_DATE_CANDLES / 2;
  return { ok: true, range: { from: lo - half, to: lo + half } };
}

/** One candle's length in seconds, from the last two (0 with fewer than two). */
const candleGap = (times: readonly number[]) =>
  times.length < 2 ? 0 : times[times.length - 1] - times[times.length - 2];
