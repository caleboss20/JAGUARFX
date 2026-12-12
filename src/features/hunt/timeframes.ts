/**
 * Hunt and timeframes: each setup is judged by the style its own timeframe
 * implies, so a trader who scalps, day trades and swings gets the right rules
 * for each setup at once (no single style to pick).
 *
 *   1m to 5m     scalp       checked against 15m (5m against 1h)   12 candles
 *   15m to 1h    day trade   checked against 4h                    24 candles
 *   2h and up    swing       checked against D (12h and D: W)      48 candles
 *
 * "Checked against": top-down analysis. A long on 5m while the 1h trend falls
 * is against the bigger picture; Hunt keeps such a match quietly instead of
 * alerting. A sideways bigger trend doesn't block anything. Pure: tested in
 * timeframes.test.ts.
 */
import type { Bar, Direction } from "./hunt";

export type TradeStyle = "scalp" | "day" | "swing";

export const STYLE_INFO: Record<
  TradeStyle,
  { label: string; timeframes: string; measure: number }
> = {
  scalp: { label: "Scalp", timeframes: "1m, 3m, 5m", measure: 12 },
  day: { label: "Day trade", timeframes: "15m, 30m, 1h", measure: 24 },
  swing: { label: "Swing", timeframes: "2h and up", measure: 48 },
};

/** The most candles after a moment any style measures (kept with new setups). */
export const MEASURE_MOST = Math.max(...Object.values(STYLE_INFO).map((s) => s.measure));

const STYLE_OF: Record<string, TradeStyle> = {
  "1m": "scalp",
  "3m": "scalp",
  "5m": "scalp",
  "15m": "day",
  "30m": "day",
  "1h": "day",
};

/** The style a setup's timeframe implies (2h and longer: swing). */
export function styleOf(interval: string): TradeStyle {
  return STYLE_OF[interval] ?? "swing";
}

/** How many candles after the moment count as "last time" for this timeframe. */
export function measureCandles(interval: string): number {
  return STYLE_INFO[styleOf(interval)].measure;
}

/** The bigger timeframe traders usually check each one against (about 4 to 12 times longer). */
const HIGHER: Record<string, string> = {
  "1m": "15m",
  "3m": "15m",
  "5m": "1h",
  "15m": "4h",
  "30m": "4h",
  "1h": "4h",
  "2h": "1d",
  "4h": "1d",
  "6h": "1d",
  "12h": "1w",
  "1d": "1w",
};

/** The higher timeframe for this one, or null when there's none worth checking. */
export function higherTimeframe(interval: string): string | null {
  return HIGHER[interval] ?? null;
}

export type Trend = "up" | "down" | "sideways";

/** The moving average a trend is read from (20 candles, the common choice). */
export const TREND_EMA = 20;
/** Candles back the average's direction is compared over. */
const TREND_SLOPE = 5;
/** Candles whose average size sets what counts as a real move. */
const TREND_RANGE = 14;
/**
 * The average must move at least half an average candle over TREND_SLOPE
 * candles to count as a trend. Measured in candle sizes, so it works the
 * same on 1m crypto and on daily forex; smaller drifts are "sideways".
 */
const TREND_MIN_MOVE = 0.5;

/**
 * The trend of these candles (oldest first): "up" when the last close is
 * above the 20-candle average and that average is rising, "down" for the
 * opposite, otherwise "sideways" (including a drift too small to matter,
 * TREND_MIN_MOVE). Undefined with too few candles.
 */
export function trendOf(bars: Bar[]): Trend | undefined {
  if (bars.length < TREND_EMA + TREND_SLOPE) return undefined;
  const k = 2 / (TREND_EMA + 1);
  let ema = bars.slice(0, TREND_EMA).reduce((a, b) => a + b.c, 0) / TREND_EMA;
  const series: number[] = [];
  for (const b of bars.slice(TREND_EMA)) {
    ema = b.c * k + ema * (1 - k);
    series.push(ema);
  }
  const now = series[series.length - 1];
  const before = series[series.length - 1 - TREND_SLOPE] ?? series[0];
  const close = bars[bars.length - 1].c;
  const recent = bars.slice(-TREND_RANGE);
  const avgRange = recent.reduce((a, b) => a + (b.h - b.l), 0) / recent.length;
  if (!(Math.abs(now - before) >= TREND_MIN_MOVE * avgRange)) return "sideways";
  if (close > now && now > before) return "up";
  if (close < now && now < before) return "down";
  return "sideways";
}

/** A long while the bigger trend falls, or a short while it rises. */
export function againstTrend(direction: Direction, trend: Trend | undefined): boolean {
  return (direction === "long" && trend === "down") || (direction === "short" && trend === "up");
}

/** "The 4h trend is up, the same way." for the alert card. */
export function trendLine(
  direction: Direction,
  higher: { label: string; trend: Trend } | undefined,
): string | undefined {
  if (!higher) return undefined;
  if (higher.trend === "sideways") return `The ${higher.label} trend is sideways.`;
  const same = !againstTrend(direction, higher.trend);
  return `The ${higher.label} trend is ${higher.trend}${same ? ", the same way" : ", against this trade"}.`;
}
