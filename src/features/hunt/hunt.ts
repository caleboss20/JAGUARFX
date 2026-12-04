/**
 * Hunt's brain (pure functions, no React): remember a moment on the chart,
 * then tell whether the live chart is playing out the same setup again.
 *
 * Two checks, so it works for any trading style:
 *   1. The EVENT: was the remembered moment a liquidity sweep (price pokes
 *      above a recent high, or below a recent low, then closes back inside)?
 *      If so, a match needs the same kind of sweep right now.
 *   2. The SHAPE: the last 30 candles, scaled to the same size, compared
 *      candle by candle (correlation of highs, lows and closes).
 * A sweep setup matches at a lower shape score than a shape-only one,
 * because the event already says a lot.
 */

import type { Drawing } from "@/features/trade/drawings-store";

export type Bar = { t: number; o: number; h: number; l: number; c: number };

export type Direction = "long" | "short";
export type Trigger = "sweep-high" | "sweep-low" | "shape";

export type HuntSetup = {
  id: string;
  name: string;
  symbol: string;
  interval: string;
  /** Open time (ms) of the candle you picked. */
  time: number;
  direction: Direction;
  trigger: Trigger;
  /** The high or low that was swept. */
  level?: number;
  /** Candles around the moment: WINDOW before (ending at it) and up to AFTER after. */
  bars: Bar[];
  /** Index of your candle inside `bars`. */
  at: number;
  /** How far price went your way in the candles after (%), if known. */
  movePct?: number;
  /** "chart": you remembered it. "missed": a trade you didn't take. */
  source: "chart" | "missed";
  createdAt: number;
  /** Your drawings on that market when you remembered it (shown on Hunt's chart). */
  drawings?: Drawing[];
};

/** "taken": you pressed Hunt it. "same" / "not": your feedback. "let-go": Not now. */
export type MatchStatus = "new" | "same" | "not" | "let-go" | "taken";

/** How the trade Hunt pointed out would have ended (a "shadow trade"). */
export type Outcome = "win" | "loss" | "none";

export type HuntMatch = {
  id: string;
  setupId: string;
  symbol: string;
  interval: string;
  /** Open time of the candle that completed the match. */
  time: number;
  /** How alike the shapes are, 0-100. */
  score: number;
  bars: Bar[];
  level?: number;
  firedAt: number;
  status: MatchStatus;
  /** The shadow trade: entry at the close of the match candle. */
  entry?: number;
  stop?: number;
  target?: number;
  outcome?: Outcome;
  /** Result in R (target = +reward/risk, stop = -1). */
  r?: number;
};

/** Candles compared (ending at the setup's candle). */
export const WINDOW = 30;
/** Candles kept after the moment, to see what happened next. */
export const AFTER = 12;
/** A swing high / low is the extreme of this many candles before. */
const LOOKBACK = 20;
/** The poke can be up to this many candles before the close back inside. */
const SWEEP_SPAN = 3;
/** Shape scores needed for a match. */
export const MIN_SCORE_SWEEP = 60;
export const MIN_SCORE_SHAPE = 82;

// ---------------------------------------------------------------------------
// The event: liquidity sweeps
// ---------------------------------------------------------------------------

/**
 * Did candle `i` complete a sweep? Some candle in the last SWEEP_SPAN went
 * beyond the extreme of the LOOKBACK candles before it, and candle `i` closed
 * back inside that level.
 */
export function sweepAt(
  bars: Bar[],
  i: number,
): { trigger: "sweep-high" | "sweep-low"; level: number } | null {
  for (let j = i; j > i - SWEEP_SPAN && j >= LOOKBACK; j--) {
    const before = bars.slice(j - LOOKBACK, j);
    const high = Math.max(...before.map((b) => b.h));
    const low = Math.min(...before.map((b) => b.l));
    if (bars[j].h > high && bars[i].c < high) return { trigger: "sweep-high", level: high };
    if (bars[j].l < low && bars[i].c > low) return { trigger: "sweep-low", level: low };
  }
  return null;
}

// ---------------------------------------------------------------------------
// The shape
// ---------------------------------------------------------------------------

function correlation(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  const ma = a.slice(0, n).reduce((s, x) => s + x, 0) / n;
  const mb = b.slice(0, n).reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let k = 0; k < n; k++) {
    num += (a[k] - ma) * (b[k] - mb);
    da += (a[k] - ma) ** 2;
    db += (b[k] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/**
 * How alike two runs of candles look, 0-100, whatever their price level
 * (BTC at 50,000 can match ETH at 3,000). Compares the last WINDOW candles.
 */
export function shapeScore(a: Bar[], b: Bar[]) {
  const n = Math.min(WINDOW, a.length, b.length);
  if (n < 10) return 0;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const r =
    (correlation(
      x.map((v) => v.c),
      y.map((v) => v.c),
    ) *
      2 +
      correlation(
        x.map((v) => v.h),
        y.map((v) => v.h),
      ) +
      correlation(
        x.map((v) => v.l),
        y.map((v) => v.l),
      )) /
    4;
  return Math.round(Math.max(0, r) * 100);
}

// ---------------------------------------------------------------------------
// Remembering a moment
// ---------------------------------------------------------------------------

/**
 * Which way was the trade? If candles after the moment are known, the way
 * price went further; otherwise a sweep of a high means short, of a low long.
 */
export function guessDirection(bars: Bar[], at: number, trigger: Trigger): Direction {
  const after = bars.slice(at + 1, at + 1 + AFTER);
  if (after.length >= 3) {
    const c = bars[at].c;
    const up = Math.max(...after.map((b) => b.h)) - c;
    const down = c - Math.min(...after.map((b) => b.l));
    return down > up ? "short" : "long";
  }
  if (trigger === "sweep-high") return "short";
  if (trigger === "sweep-low") return "long";
  return bars[at].c >= bars[at].o ? "long" : "short";
}

/** How far price went in `direction` within AFTER candles (%). */
export function moveAfter(bars: Bar[], at: number, direction: Direction) {
  const after = bars.slice(at + 1, at + 1 + AFTER);
  if (after.length < 3) return undefined;
  const c = bars[at].c;
  const best =
    direction === "long"
      ? Math.max(...after.map((b) => b.h)) - c
      : c - Math.min(...after.map((b) => b.l));
  return Math.round((Math.max(0, best) / c) * 10_000) / 100;
}

const NAMES: Record<Trigger, Record<Direction, string>> = {
  "sweep-high": { short: "Sweep of the high, short", long: "Sweep of the high, long" },
  "sweep-low": { long: "Sweep of the low, long", short: "Sweep of the low, short" },
  shape: { long: "Long setup", short: "Short setup" },
};

/** Builds a setup from the chart's candles and the candle you picked. */
export function makeSetup(input: {
  bars: Bar[];
  index: number;
  symbol: string;
  interval: string;
  source: HuntSetup["source"];
  now: number;
  /** Known direction (a journal trade); otherwise worked out from the candles. */
  direction?: Direction;
}): HuntSetup | null {
  const { bars, index, symbol, interval, source, now } = input;
  if (index < 10 || index >= bars.length) return null;
  const from = Math.max(0, index - WINDOW + 1);
  const window = bars.slice(from, index + 1 + AFTER);
  const at = index - from;
  const sweep = sweepAt(bars, index);
  const trigger: Trigger = sweep?.trigger ?? "shape";
  const direction = input.direction ?? guessDirection(window, at, trigger);
  return {
    id: `hs-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: NAMES[trigger][direction],
    symbol,
    interval,
    time: bars[index].t,
    direction,
    trigger,
    level: sweep?.level,
    bars: window,
    at,
    movePct: moveAfter(window, at, direction),
    source,
    createdAt: now,
  };
}

// ---------------------------------------------------------------------------
// Matching the live chart
// ---------------------------------------------------------------------------

/**
 * Does the chart, as of its last CLOSED candle, play out this setup?
 * `bars` must be the setup's market and timeframe, oldest first.
 */
export function matchSetup(
  setup: HuntSetup,
  bars: Bar[],
): { score: number; level?: number } | null {
  const i = bars.length - 1;
  if (i < LOOKBACK + 1) return null;
  let level: number | undefined;
  if (setup.trigger !== "shape") {
    const sweep = sweepAt(bars, i);
    if (!sweep || sweep.trigger !== setup.trigger) return null;
    level = sweep.level;
  }
  const score = shapeScore(setup.bars.slice(0, setup.at + 1), bars);
  const min = setup.trigger === "shape" ? MIN_SCORE_SHAPE : MIN_SCORE_SWEEP;
  return score >= min ? { score, level } : null;
}

// ---------------------------------------------------------------------------
// Levels for "Hunt it", and the shadow trade
// ---------------------------------------------------------------------------

/** Candles a shadow trade is followed for before it counts as "none". */
export const SHADOW_BARS = 48;

/**
 * Stop and target for trading a match at `price`:
 *   stop: just beyond the extreme of the last 3 candles (above them for a
 *         short, below for a long): where the setup is proven wrong;
 *   target: as far as price went last time, but at least 2x the risk.
 */
export function huntLevels(setup: HuntSetup, bars: Bar[], price: number) {
  const recent = bars.slice(-3);
  const buffer = price * 0.0005;
  const short = setup.direction === "short";
  let stop = short
    ? Math.max(...recent.map((b) => b.h)) + buffer
    : Math.min(...recent.map((b) => b.l)) - buffer;
  if (short ? stop <= price : stop >= price) stop = short ? price * 1.005 : price * 0.995;
  const risk = Math.abs(price - stop);
  const lastMove = setup.movePct ? (price * setup.movePct) / 100 : 0;
  const reward = Math.max(lastMove, risk * 2);
  const target = short ? price - reward : price + reward;
  return {
    side: short ? ("sell" as const) : ("buy" as const),
    stop,
    target,
    rr: Math.round((reward / risk) * 10) / 10,
  };
}

/**
 * How the shadow trade ended, from the candles after the match (oldest
 * first). The stop is checked first within a candle (the careful reading).
 * Null while it's still running.
 */
export function resolveShadow(
  m: Pick<HuntMatch, "entry" | "stop" | "target">,
  direction: Direction,
  after: Bar[],
): { outcome: Outcome; r: number } | null {
  const { entry, stop, target } = m;
  if (entry === undefined || stop === undefined || target === undefined) return null;
  const risk = Math.abs(entry - stop) || 1;
  const reward = Math.round((Math.abs(target - entry) / risk) * 10) / 10;
  for (const b of after.slice(0, SHADOW_BARS)) {
    if (direction === "short" ? b.h >= stop : b.l <= stop) return { outcome: "loss", r: -1 };
    if (direction === "short" ? b.l <= target : b.h >= target) return { outcome: "win", r: reward };
  }
  return after.length >= SHADOW_BARS ? { outcome: "none", r: 0 } : null;
}

export const directionLabel = (d: Direction) => (d === "long" ? "Long" : "Short");
