/**
 * One look at one chart: what Hunt does each time a candle closes.
 *
 * Pure (no React, no browser, no network), so the very same steps run in two
 * places and can never drift apart:
 *   - the open tab, every few seconds (components/hunt-watcher.tsx)
 *   - the server, once a minute while no tab is open, so alerts reach your
 *     phone (server-hunt.ts, through /api/watch)
 *
 * The caller fetches the candles; this decides. It returns how running shadow
 * trades ended and the setups the chart is playing out again, each already
 * marked quiet or worth an alert.
 */
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import {
  huntLevels,
  learnedMin,
  matchSetup,
  onePerMoment,
  pastReward,
  resolveShadow,
  setupRecord,
  sideWords,
  whyQuiet,
  type Bar,
  type Direction,
  type HuntMatch,
  type HuntSetup,
  type Outcome,
} from "./hunt";
import type { HuntPrefs } from "./hunt-prefs";
import type { Trend } from "./timeframes";

/** Candles fetched for each look (enough for the shape, the event and the stop). */
export const HUNT_BARS = 80;
/** Matches kept (newest first). */
export const KEEP_MATCHES = 60;
/** Longest setup name put in an alert (it's your own text, kept short on a lock screen). */
const NAME_IN_ALERT = 60;

/** Setups Hunt watches: not archived, on a timeframe it can watch. */
export const isWatched = (s: Pick<HuntSetup, "interval" | "archivedAt">) =>
  !s.archivedAt && watchable(s.interval);

/** Timeframes Hunt can watch: Binance's own candles, 1 minute or longer. */
export function watchable(interval: string): boolean {
  const spec = intervalSpec(interval);
  return !!spec && spec.factor === 1 && !spec.months && spec.ms >= 60_000;
}

/** "BTC/USDT 15m": the market and timeframe in words. */
export function preyTitle(s: Pick<HuntSetup, "symbol" | "interval">): string {
  const name = marketInfo(s.symbol)?.displayName ?? s.symbol;
  return `${name} ${intervalSpec(s.interval)?.label ?? s.interval}`;
}

/** Where a match opens in Jaguar. */
export const matchHref = (m: Pick<HuntMatch, "id">) => `/hunt?match=${encodeURIComponent(m.id)}`;

/** Candle rows (Binance's shape: open time, open, high, low, close...) to closed bars only. */
export function closedBarsFrom(rows: (string | number)[][], barMs: number, now: number): Bar[] {
  return rows
    .filter((r) => Number(r[0]) + barMs <= now)
    .map((r) => ({ t: Number(r[0]), o: +r[1], h: +r[2], l: +r[3], c: +r[4] }))
    .filter((b) => [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite));
}

/** The bigger timeframe's trend, if it could be read. */
export type HigherTrend = { label: string; trend: Trend } | undefined;

export type ShadowResult = { id: string; outcome: Outcome; r: number };

export type ScanInput = {
  setups: HuntSetup[];
  matches: HuntMatch[];
  symbol: string;
  interval: string;
  /** Closed candles of this market and timeframe, oldest first. */
  bars: Bar[];
  prefs: HuntPrefs;
  /** Asked only when a setup matches (it may cost a fetch). */
  higherTrend: () => Promise<HigherTrend>;
  now: number;
  newId: () => string;
};

/**
 * One look at a chart: shadow trades that ended, and the setups it plays out
 * again (before "one per moment": see mergeMatches).
 */
export async function scanChart(
  input: ScanInput,
): Promise<{ outcomes: ShadowResult[]; found: HuntMatch[] }> {
  const { setups, matches, symbol, interval, bars, prefs, now } = input;
  if (!bars.length) return { outcomes: [], found: [] };
  const outcomes: ShadowResult[] = [];
  // Shadow trades still running on this chart: did they reach target or stop?
  for (const m of matches) {
    if (m.symbol !== symbol || m.interval !== interval || m.outcome) continue;
    const setup = setups.find((s) => s.id === m.setupId);
    if (!setup) continue;
    // Older than the candles we have: we can't tell any more.
    const res =
      m.time < bars[0].t
        ? { outcome: "none" as const, r: 0 }
        : resolveShadow(
            m,
            setup.direction,
            bars.filter((b) => b.t > m.time),
          );
    if (res) outcomes.push({ id: m.id, ...res });
  }

  const found: HuntMatch[] = [];
  const last = bars[bars.length - 1];
  for (const s of setups) {
    if (s.symbol !== symbol || s.interval !== interval || s.archivedAt) continue;
    const m = matchSetup(s, bars, learnedMin(s, matches));
    if (!m) continue;
    const lv = huntLevels(s, bars, last.c, prefs.stop);
    // Worth a sound and a card? Last time must have gone your minimum
    // reward-to-risk (and, if you asked, the setup must have proved itself).
    const pastR = pastReward(s, prefs.stop);
    const rec = setupRecord(matches.filter((x) => x.setupId === s.id));
    // Top-down: a match against the bigger trend is kept quietly.
    const higher = await input.higherTrend();
    const quietWhy = whyQuiet({
      setup: s,
      at: last.t,
      pastR,
      minRR: prefs.minRR,
      higherTrend: higher?.trend,
      checkTrend: prefs.checkTrend,
      proof: { minLikely: prefs.minLikely, wins: rec.wins, decided: rec.wins + rec.losses },
    });
    found.push({
      pastR,
      ...(higher ? { higher } : {}),
      ...(quietWhy ? { quiet: true, quietWhy } : {}),
      entry: last.c,
      stop: lv.stop,
      target: lv.target,
      id: input.newId(),
      setupId: s.id,
      symbol,
      interval,
      time: last.t,
      score: m.score,
      level: m.level,
      bars: bars.slice(-30),
      firedAt: now,
      status: "new",
    });
  }
  return { outcomes, found };
}

/** Writes ended shadow trades into the list of matches. */
export function applyOutcomes(matches: HuntMatch[], outcomes: ShadowResult[]): HuntMatch[] {
  if (!outcomes.length) return matches;
  const by = new Map(outcomes.map((o) => [o.id, o]));
  return matches.map((m) => {
    const o = by.get(m.id);
    return o ? { ...m, outcome: o.outcome, r: o.r } : m;
  });
}

/**
 * Adds the found matches not seen before: one per moment (the closest of
 * your setups, never the same candle twice), newest first, KEEP_MATCHES kept.
 */
export function mergeMatches(
  found: HuntMatch[],
  matches: HuntMatch[],
  setups: HuntSetup[],
): { matches: HuntMatch[]; fresh: HuntMatch[] } {
  const fresh = onePerMoment(found, matches, setups);
  return {
    fresh,
    matches: fresh.length ? [...fresh, ...matches].slice(0, KEEP_MATCHES) : matches,
  };
}

/** The words of an alert, the same in the tab and on your phone. */
export function alertWords(
  setup: Pick<HuntSetup, "symbol" | "interval" | "name" | "direction" | "avoid">,
  extra?: string,
): { title: string; body: string } {
  const name = setup.name.replace(/\s+/g, " ").trim().slice(0, NAME_IN_ALERT);
  return setup.avoid
    ? {
        title: "Careful: a setup you avoid",
        body: `${preyTitle(setup)} looks like "${name}", a setup you marked as bad. Think twice before trading it.`,
      }
    : {
        title: "There's prey out there",
        body: `${preyTitle(setup)} just played out your setup "${name}": ${sideWords(setup.direction)}.${extra ? ` ${extra}` : ""}`,
      };
}

/** A match's own key: the setup and the candle (the same in the tab and on the server). */
export const momentKey = (m: Pick<HuntMatch, "setupId" | "time">) => `${m.setupId}|${m.time}`;

/** A list saved as JSON, keeping only items that pass `ok` (damaged data: empty, never a crash). */
export function parseSavedList<T>(
  value: string | null | undefined,
  ok: (x: unknown) => boolean,
  max: number,
): T[] {
  if (!value) return [];
  try {
    const v: unknown = JSON.parse(value);
    return Array.isArray(v) ? (v.filter(ok).slice(0, max) as T[]) : [];
  } catch {
    return [];
  }
}

/** Enough of a saved setup to scan with (the rest is checked where it's used). */
export function isSavedSetup(x: unknown): boolean {
  const s = x as HuntSetup | null;
  return (
    !!s &&
    typeof s.id === "string" &&
    typeof s.symbol === "string" &&
    typeof s.interval === "string" &&
    typeof s.name === "string" &&
    (s.direction === "long" || s.direction === "short") &&
    Array.isArray(s.bars) &&
    (s.sessions === undefined || Array.isArray(s.sessions))
  );
}

export function isSavedMatch(x: unknown): boolean {
  const m = x as HuntMatch | null;
  return (
    !!m &&
    typeof m.id === "string" &&
    typeof m.setupId === "string" &&
    typeof m.symbol === "string" &&
    typeof m.interval === "string" &&
    Array.isArray(m.bars)
  );
}

/**
 * The match an alert points to: by its id, or (when the open tab saved its
 * own copy under another id) by its setup and candle.
 */
export function findMatch(
  matches: HuntMatch[],
  q: { id?: string | null; setupId?: string | null; at?: number | null },
): HuntMatch | undefined {
  return (
    matches.find((m) => !!q.id && m.id === q.id) ??
    matches.find((m) => !!q.setupId && m.setupId === q.setupId && m.time === q.at)
  );
}

/** Which way a match's shadow trade goes, read from its levels (stop below entry: a buy). */
export function matchSide(m: Pick<HuntMatch, "entry" | "stop">): Direction | undefined {
  if (m.entry === undefined || m.stop === undefined || m.entry === m.stop) return undefined;
  return m.stop < m.entry ? "long" : "short";
}
