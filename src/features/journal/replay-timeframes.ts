/**
 * Which candles suit a trade of a given length, and which bigger ones to try when
 * those aren't kept any more. No screen here.
 */
import { intervalSpec, TRADE_INTERVALS } from "@/features/market/symbols";

/** Timeframes the journal's views choose from (Binance interval + length). */
const TIMEFRAMES = [
  { api: "1m", label: "1m", ms: 60_000 },
  { api: "5m", label: "5m", ms: 300_000 },
  { api: "15m", label: "15m", ms: 900_000 },
  { api: "1h", label: "1h", ms: 3_600_000 },
  { api: "4h", label: "4h", ms: 14_400_000 },
  { api: "1d", label: "1D", ms: 86_400_000 },
] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

export type ViewId = "big" | "setup" | "entry";

/**
 * Timeframe for each view. The Entry view uses the smallest timeframe where
 * the trade spans at most ~60 candles; Setup is one step up, Big picture three.
 */
export function timeframesFor(durationMs: number): Record<ViewId, Timeframe> {
  let i = TIMEFRAMES.findIndex((t) => durationMs / t.ms <= 60);
  if (i < 0) i = TIMEFRAMES.length - 1;
  const at = (k: number) => TIMEFRAMES[Math.min(k, TIMEFRAMES.length - 1)];
  return { entry: at(i), setup: at(i + 1), big: at(i + 3) };
}

/** Candles after the exit, for context. */
export const BARS_AFTER = 30;

const DAY_MS = 86_400_000;
/** Months differ in length; this is near enough to know how far back to ask. */
const MONTH_MS = 30 * DAY_MS;
/** One answer from a price source holds at most 1000 candles, with those before and after the trade. */
const MOST_TRADE_BARS = 600;

/** One size of candle to try: what we ask for, and how many of those make one of ours. */
export type Step = { value: string; api: string; ms: number; factor: number; months?: number };

const stepOf = (interval: string): Step | null => {
  const spec = intervalSpec(interval);
  return (
    spec && {
      value: spec.value,
      api: spec.api,
      ms: spec.ms || MONTH_MS * spec.factor,
      factor: spec.factor,
      months: spec.months,
    }
  );
};

/**
 * The candles to try for a trade, best first: the ones asked for, then bigger and
 * bigger up to a day. Small ones are only kept for recent weeks, and can't hold a
 * trade that ran for days.
 */
export function stepsFor(interval: string, durationMs: number): Step[] {
  const wanted = stepOf(interval);
  if (!wanted) return [];
  const bigger = TRADE_INTERVALS.flatMap((i) => {
    const step = i.group === "Seconds" || i.ms > DAY_MS ? null : stepOf(i.value);
    return step && step.ms > wanted.ms ? [step] : [];
  }).filter((s) => s.ms <= DAY_MS);
  return [wanted, ...bigger].filter((s) => s.ms >= DAY_MS || durationMs / s.ms <= MOST_TRADE_BARS);
}
