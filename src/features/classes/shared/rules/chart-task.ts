/**
 * "Same chart for everyone": an assignment where each student gets the same
 * past moment, candle by candle, and takes one trade or stays out. The mentor
 * then compares what they did.
 *
 * The assignment keeps its own copy of the candles. Price history for short
 * timeframes disappears after some weeks, and two students must never see
 * different prices for the same question. No screen here; see chart-*.tsx.
 */
import { exitOn, stopValid, type Bar, type BtOpen } from "@/features/backtest/backtest-engine";
import type { VelaBar } from "@/features/charting/bars";
import { asRecord, asValues } from "@/lib/stored";
import type { StudentTrade, TradeRules, TradeSide } from "./trade-rules";

/** [when it opened (Unix seconds), open, high, low, close]: short, because it is saved. */
export type Candle = [number, number, number, number, number];

/** The past moment itself, saved inside the assignment. */
export type ChartMoment = {
  interval: ChartInterval;
  candles: Candle[];
  /** How many students see at the start. The others come one at a time. */
  shown: number;
  /** Students don't see which market or date it is, so nobody can look up what happened. */
  hideMarket: boolean;
};

/** One trade on the chart. It always has a stop, like the backtester. */
export type ChartTrade = {
  side: TradeSide;
  /** Which candle's close they entered on, counted from the first candle. */
  entryAt: number;
  stop: number;
  target: number | null;
  riskPct: number;
};

/** What one student did on the chart: at most one for each assignment. */
export type ChartAnswer = {
  taskId: string;
  answeredAt: number;
  /** null: they looked and stayed out, which is an answer too. */
  trade: ChartTrade | null;
  strategy?: string;
  /** Answers to the mentor's questions, in their order. */
  replies?: string[];
};

/** Timeframes whose history reaches back far enough, and how many days are safe to ask for. */
export const CHART_INTERVALS = {
  "15m": { name: "15 minutes", ms: 900_000, daysBack: 50 },
  "1h": { name: "1 hour", ms: 3_600_000, daysBack: 600 },
  "4h": { name: "4 hours", ms: 14_400_000, daysBack: 600 },
  "1d": { name: "1 day", ms: 86_400_000, daysBack: 1_500 },
} as const;
export type ChartInterval = keyof typeof CHART_INTERVALS;
const isInterval = (v: unknown): v is ChartInterval =>
  typeof v === "string" && Object.hasOwn(CHART_INTERVALS, v);

/** Candles before the moment: enough to read the market, few enough to save. */
export const CANDLES_BEFORE = 120;
/** How many candles a mentor can let students play. */
export const CANDLES_AFTER = [20, 40, 60, 100] as const;
/** With fewer than these the question isn't fair. */
const FEWEST_BEFORE = 40;
const FEWEST_AFTER = 10;

/**
 * The moment as it is saved, or null when there aren't enough candles around
 * it. A candle still open at `at` is hidden: its high and low belong to the future.
 */
export function momentFrom(
  bars: VelaBar[],
  interval: ChartInterval,
  at: number,
  after: number,
  hideMarket: boolean,
): ChartMoment | null {
  const isPast = (b: VelaBar) => b.time + CHART_INTERVALS[interval].ms <= at;
  const before = bars.filter(isPast).slice(-CANDLES_BEFORE);
  const later = bars.filter((b) => !isPast(b)).slice(0, after);
  if (before.length < FEWEST_BEFORE || later.length < FEWEST_AFTER) return null;
  return {
    interval,
    hideMarket,
    shown: before.length,
    candles: [...before, ...later].map((b) => [b.time / 1000, b.open, b.high, b.low, b.close]),
  };
}

const barOf = ([time, open, high, low, close]: Candle): Bar => ({ time, open, high, low, close });

/** The candles as the chart draws them. */
export const chartBars = (chart: ChartMoment): VelaBar[] =>
  chart.candles.map((c) => ({ ...barOf(c), time: c[0] * 1000, volume: 0 }));

/** The price they entered at: the close of the candle they chose (4 is the close in Candle). */
export const entryOf = (chart: ChartMoment, t: ChartTrade) => chart.candles[t.entryAt][4];

/** Could this trade have been taken on this chart? A saved answer may be damaged. */
export const isPossible = (chart: ChartMoment, t: ChartTrade) =>
  Number.isInteger(t.entryAt) &&
  t.entryAt >= chart.shown - 1 &&
  t.entryAt < chart.candles.length &&
  stopValid(t.side, entryOf(chart, t), t.stop);

/** How a trade on the chart ended. "end" means neither its stop nor its target was reached. */
export type Outcome = { reason: "stop" | "target" | "end"; exit: number; r: number };

/** What the trade made, by the backtester's own rules; closed at the last candle if still open. */
export function outcomeOf(chart: ChartMoment, t: ChartTrade): Outcome {
  const entry = entryOf(chart, t);
  const open: BtOpen = {
    id: "",
    side: t.side,
    entry,
    stop: t.stop,
    target: t.target ?? undefined,
    size: 1,
    risk: 1,
    openedAt: chart.candles[t.entryAt][0],
  };
  const inR = (exit: number) =>
    ((exit - entry) * (t.side === "buy" ? 1 : -1)) / Math.abs(entry - t.stop);
  for (const candle of chart.candles.slice(t.entryAt + 1)) {
    const hit = exitOn(open, barOf(candle));
    if (hit)
      return {
        reason: hit.reason === "target" ? "target" : "stop",
        exit: hit.exit,
        r: inR(hit.exit),
      };
  }
  const last = chart.candles.at(-1)![4];
  return { reason: "end", exit: last, r: inR(last) };
}

/** The answer as a trade like any other, so the same rules and figures work for it. */
export function tradeOf(chart: ChartMoment, symbol: string, a: ChartAnswer): StudentTrade | null {
  const t = a.trade;
  if (!t || !isPossible(chart, t)) return null;
  const entry = entryOf(chart, t);
  return {
    id: `${a.taskId}-answer`,
    symbol,
    side: t.side,
    strategy: a.strategy ?? null,
    riskPct: t.riskPct,
    reward: t.target === null ? null : Math.abs(t.target - entry) / Math.abs(entry - t.stop),
    resultPct: t.riskPct * outcomeOf(chart, t).r,
    // It belongs to the day they did it, not to the past day on the chart.
    openedAt: a.answeredAt,
    closedAt: a.answeredAt,
    replies: a.replies,
  };
}

/** Rules about the clock mean nothing for one trade on a past chart. */
export const chartRules = <R extends TradeRules>(r: R): R => ({
  ...r,
  // There are no orders on a past chart, only the moment the student steps in.
  orderTypes: null,
  hours: null,
  maxTradesPerDay: null,
  maxDailyLossPct: null,
});

/** Five positive prices that fit together: the high is the highest and the low the lowest. */
const isCandle = (v: unknown): v is Candle => {
  if (!Array.isArray(v) || v.length !== 5) return false;
  if (!v.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0)) return false;
  const [, open, high, low, close] = v as Candle;
  return high >= Math.max(open, close) && low <= Math.min(open, close);
};

/** A saved chart, or null when any of it can't be right: a chart with holes would be unfair. */
export function readChart(v: unknown): ChartMoment | null {
  const c = asRecord<ChartMoment>(v);
  if (!c || !isInterval(c.interval)) return null;
  const candles = asValues(c.candles);
  if (!candles.every(isCandle)) return null;
  const { shown } = c;
  if (!Number.isInteger(shown) || shown < 1 || shown >= candles.length) return null;
  return { interval: c.interval, candles, shown, hideMarket: c.hideMarket !== false };
}
