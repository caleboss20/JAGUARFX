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
/**
 * The event a setup waits for. Sweeps come from the chart or a picture;
 * breaks (a close beyond a recent high / low) only from a picture.
 */
export type Trigger = "sweep-high" | "sweep-low" | "break-high" | "break-low" | "shape";

/** Events you can pick for a picture setup (the free version: no AI reads it). */
export const PICTURE_TRIGGERS = ["sweep-high", "sweep-low", "break-high", "break-low"] as const;
export type PictureTrigger = (typeof PICTURE_TRIGGERS)[number];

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
  /**
   * "chart": you remembered it. "missed": a trade you didn't take.
   * "picture": from a screenshot you uploaded (no candles: matched on the event).
   */
  source: "chart" | "missed" | "picture";
  /** The screenshot (a small JPEG data URL), for picture setups. */
  image?: string;
  /** A setup NOT to take: Hunt warns you when it shows up instead of calling it prey. */
  avoid?: boolean;
  /** Your own words about it ("only in London", "after news"). */
  note?: string;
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

/**
 * Did candle `i` close beyond the extreme of the LOOKBACK candles before it
 * (a breakout), when the candle before was still inside?
 */
export function breakAt(
  bars: Bar[],
  i: number,
): { trigger: "break-high" | "break-low"; level: number } | null {
  if (i < LOOKBACK + 1) return null;
  const before = bars.slice(i - LOOKBACK, i);
  const high = Math.max(...before.map((b) => b.h));
  const low = Math.min(...before.map((b) => b.l));
  const prev = bars[i - 1].c;
  if (bars[i].c > high && prev <= high) return { trigger: "break-high", level: high };
  if (bars[i].c < low && prev >= low) return { trigger: "break-low", level: low };
  return null;
}

/** The event (sweep or break) a setup waits for, if candle `i` shows it. */
export function eventAt(bars: Bar[], i: number, trigger: Trigger) {
  if (trigger === "sweep-high" || trigger === "sweep-low") {
    const s = sweepAt(bars, i);
    return s && s.trigger === trigger ? s : null;
  }
  if (trigger === "break-high" || trigger === "break-low") {
    const b = breakAt(bars, i);
    return b && b.trigger === trigger ? b : null;
  }
  return null;
}

/** A setup from a picture: no candles of its own, so it's matched on the event alone. */
export const isPicture = (s: Pick<HuntSetup, "source" | "bars">) =>
  s.source === "picture" || s.bars.length === 0;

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
  "break-high": { long: "Break of the high, long", short: "Break of the high, short" },
  "break-low": { short: "Break of the low, short", long: "Break of the low, long" },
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

export const setupName = (trigger: Trigger, direction: Direction) => NAMES[trigger][direction];

/** In plain words: what Hunt waits for on this setup. */
export function triggerText(trigger: Trigger): string {
  switch (trigger) {
    case "sweep-high":
      return "A sweep of the high: price pokes above a recent high, then closes back below.";
    case "sweep-low":
      return "A sweep of the low: price pokes below a recent low, then closes back above.";
    case "break-high":
      return "A break of the high: a candle closes above a recent high.";
    case "break-low":
      return "A break of the low: a candle closes below a recent low.";
    default:
      return "The shape of the candles before your moment.";
  }
}

/** Builds a setup from a screenshot: you say what it shows; Hunt waits for that event. */
export function makePictureSetup(input: {
  image: string;
  symbol: string;
  interval: string;
  trigger: PictureTrigger;
  direction: Direction;
  name?: string;
  note?: string;
  now: number;
}): HuntSetup {
  const { now } = input;
  return {
    id: `hs-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name?.trim().slice(0, 60) || NAMES[input.trigger][input.direction],
    symbol: input.symbol,
    interval: input.interval,
    time: now,
    direction: input.direction,
    trigger: input.trigger,
    bars: [],
    at: 0,
    source: "picture",
    image: input.image,
    note: input.note?.trim().slice(0, 200) || undefined,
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
  /** Learned bar for this setup (learnedMin); defaults to the standard one. */
  minScore?: number,
): { score: number; level?: number } | null {
  const i = bars.length - 1;
  if (i < LOOKBACK + 1) return null;
  let level: number | undefined;
  if (setup.trigger !== "shape") {
    const ev = eventAt(bars, i, setup.trigger);
    if (!ev) return null;
    level = ev.level;
  }
  // A picture has no candles to compare: the event is the match.
  if (isPicture(setup)) return setup.trigger === "shape" ? null : { score: 0, level };
  const score = shapeScore(setup.bars.slice(0, setup.at + 1), bars);
  const min = minScore ?? (setup.trigger === "shape" ? MIN_SCORE_SHAPE : MIN_SCORE_SWEEP);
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

// ---------------------------------------------------------------------------
// Learning: each setup's own record tunes how alike a chart must be
// ---------------------------------------------------------------------------

/** Labelled matches needed before Hunt changes how picky it is. */
export const LEARN_AFTER = 5;
/** How far Hunt can raise / lower the "how alike" bar for one setup. */
export const MAX_RAISE = 12;
export const MAX_LOWER = 4;

export type SetupRecord = {
  spotted: number;
  wins: number;
  losses: number;
  /** Your feedback: "Yes, same setup" / "Not the same". */
  same: number;
  not: number;
  /** Wins out of decided shadow trades, 0-1 (undefined until one is decided). */
  winRate?: number;
  /** Average R of decided shadow trades. */
  avgR?: number;
};

export function setupRecord(matches: HuntMatch[]): SetupRecord {
  const wins = matches.filter((m) => m.outcome === "win");
  const losses = matches.filter((m) => m.outcome === "loss");
  const decided = wins.length + losses.length;
  return {
    spotted: matches.length,
    wins: wins.length,
    losses: losses.length,
    same: matches.filter((m) => m.status === "same").length,
    not: matches.filter((m) => m.status === "not").length,
    winRate: decided ? wins.length / decided : undefined,
    avgR: decided ? [...wins, ...losses].reduce((s, m) => s + (m.r ?? 0), 0) / decided : undefined,
  };
}

/** What one past match taught: + good, - bad, undefined nothing yet. */
function lesson(m: HuntMatch): number | undefined {
  if (m.status === "not") return -1; // you said it wasn't your setup
  if (m.outcome === "win") return m.r ?? 1;
  if (m.outcome === "loss") return -1;
  if (m.status === "same") return 0.5;
  return undefined;
}

/**
 * How alike a chart must be for this setup, learned from its past matches.
 * Hunt tries stricter bars and keeps the one whose past matches did best
 * (at least 3 kept). With a strong record it may look a little wider.
 */
export function learnedMin(setup: HuntSetup, matches: HuntMatch[]): number {
  const base = setup.trigger === "shape" ? MIN_SCORE_SHAPE : MIN_SCORE_SWEEP;
  const samples = matches
    .filter((m) => m.setupId === setup.id)
    .map((m) => ({ score: m.score, v: lesson(m) }))
    .filter((s): s is { score: number; v: number } => s.v !== undefined);
  if (samples.length < LEARN_AFTER) return base;
  const avg = (min: number) => {
    const kept = samples.filter((s) => s.score >= min);
    return kept.length >= 3 ? kept.reduce((a, s) => a + s.v, 0) / kept.length : undefined;
  };
  let best = base;
  let bestAvg = avg(base)!;
  for (let t = base + 1; t <= Math.min(99, base + MAX_RAISE); t++) {
    const a = avg(t);
    if (a !== undefined && a > bestAvg + 0.05) {
      best = t;
      bestAvg = a;
    }
  }
  // Every lesson good so far: widen the net a little.
  if (best === base && samples.every((s) => s.v > 0) && samples.length >= LEARN_AFTER)
    return base - MAX_LOWER;
  return best;
}

/** "5 of 8 reached target (63%), avg +0.9R" or undefined before any is decided. */
export function recordLine(rec: SetupRecord): string | undefined {
  if (rec.winRate === undefined) return undefined;
  const decided = rec.wins + rec.losses;
  const r = rec.avgR ?? 0;
  return `${rec.wins} of ${decided} reached the target (${Math.round(rec.winRate * 100)}%), average ${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}R`;
}

/**
 * Several of your setups can match the same candle (you remembered similar
 * moments). Hunt shows that moment once: the closest match per market,
 * timeframe, candle and direction, and none already shown for it.
 */
export function onePerMoment(
  found: HuntMatch[],
  existing: HuntMatch[],
  setups: HuntSetup[],
): HuntMatch[] {
  const dir = (m: HuntMatch) => setups.find((s) => s.id === m.setupId)?.direction ?? "";
  const key = (m: HuntMatch) => `${m.symbol}|${m.interval}|${m.time}|${dir(m)}`;
  const shown = new Set(existing.map(key));
  const best = new Map<string, HuntMatch>();
  for (const m of found) {
    const k = key(m);
    if (shown.has(k)) continue;
    const cur = best.get(k);
    if (!cur || m.score > cur.score) best.set(k, m);
  }
  return [...best.values()];
}

/**
 * The setup Hunt just spotted on this chart, if any: a new match on this
 * market and timeframe from the last two candles (at least two minutes).
 * The eye in the chart's bar and the arrow on the chart both use it, so they
 * always agree.
 */
export function freshPrey(
  matches: HuntMatch[],
  setups: HuntSetup[],
  symbol: string,
  interval: string,
  barMs: number,
  now: number,
): { match: HuntMatch; setup: HuntSetup } | null {
  const match = matches.find(
    (m) =>
      m.symbol === symbol &&
      m.interval === interval &&
      m.status === "new" &&
      now - m.firedAt < Math.max(2 * barMs, 120_000),
  );
  const setup = match && setups.find((s) => s.id === match.setupId);
  return match && setup ? { match, setup } : null;
}

/** "Last time +1.6%" (or "−1.6%" after a short): how far price moved after your moment. */
export function lastTimeLabel(setup: Pick<HuntSetup, "movePct" | "direction" | "avoid">): string {
  const sign = setup.direction === "short" ? "−" : "+";
  const move = setup.movePct !== undefined ? ` ${sign}${setup.movePct}%` : "";
  return `${setup.avoid ? "Careful: last time" : "Last time"}${move}`;
}
