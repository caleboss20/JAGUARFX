"use client";
/**
 * Hunt's memory: your remembered setups and what Hunt spotted, saved in this
 * browser (localStorage) and shared live between the chart, the alert card
 * and the Hunt page (useSyncExternalStore, synced across tabs too).
 */
import { useSyncExternalStore } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { bucketStart, intervalSpec } from "@/features/market/symbols";
import { getDrawings, type Drawing } from "@/features/trade/drawings-store";
import {
  makePictureSetup,
  makeSetup,
  WINDOW,
  type Bar,
  type Direction,
  type HuntMatch,
  type HuntSetup,
  type MatchStatus,
  type Outcome,
} from "./hunt";
import { MEASURE_MOST } from "./timeframes";
import type { SessionName } from "@/features/plan/plan-rules";
import { mergeMatches } from "./hunt-scan";

const SETUPS_KEY = "jaguar-hunt-setups";
const MATCHES_KEY = "jaguar-hunt-matches";
const ON_KEY = "jaguar-hunt-on";

type State = { setups: HuntSetup[]; matches: HuntMatch[]; on: boolean };
const EMPTY: State = { setups: [], matches: [], on: true };
let cache: State | null = null;
const listeners = new Set<() => void>();

function read<T>(key: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

function load(): State {
  return {
    setups: read<HuntSetup>(SETUPS_KEY).filter((s) => s && s.id && Array.isArray(s.bars)),
    matches: read<HuntMatch>(MATCHES_KEY).filter((m) => m && m.id && Array.isArray(m.bars)),
    on: localStorage.getItem(ON_KEY) !== "false",
  };
}

export function getHunt(): State {
  if (typeof window === "undefined") return EMPTY;
  if (!cache) cache = load();
  return cache;
}

/** Saves; false when the browser's storage is full (then kept for this visit only). */
function save(next: State): boolean {
  cache = next;
  let ok = true;
  try {
    localStorage.setItem(SETUPS_KEY, JSON.stringify(next.setups));
    localStorage.setItem(MATCHES_KEY, JSON.stringify(next.matches));
    localStorage.setItem(ON_KEY, String(next.on));
  } catch {
    ok = false;
  }
  listeners.forEach((l) => l());
  return ok;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SETUPS_KEY && e.key !== MATCHES_KEY && e.key !== ON_KEY) return;
    cache = load();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useHunt(): State {
  return useSyncExternalStore(subscribe, getHunt, () => EMPTY);
}

export function addSetup(s: HuntSetup) {
  const h = getHunt();
  save({ ...h, setups: [s, ...h.setups] });
}

/** Remembers the candle that opened at `time` (ms). Returns the setup, or null if too early in the history. */
export function rememberMoment(
  bars: Bar[],
  time: number,
  symbol: string,
  interval: string,
  source: HuntSetup["source"],
  /** You said which way you missed it (long or short); otherwise read from the candles. */
  direction?: Direction,
  /** A setup not to take (Hunt warns instead of alerting prey). */
  avoid = false,
): HuntSetup | null {
  const setup = makeSetup({
    bars,
    index: bars.findIndex((b) => b.t === time),
    symbol,
    interval,
    source,
    now: Date.now(),
    direction,
  });
  if (!setup) return null;
  const saved = avoid ? { ...setup, avoid: true, name: `Avoid: ${setup.name}` } : setup;
  addSetup({ ...saved, drawings: getDrawings(symbol) });
  return saved;
}

/**
 * A setup from a screenshot. Returns false if the browser had no room left
 * to keep the picture (it's then removed again, so nothing half-saved stays).
 */
export function addPictureSetup(input: Omit<Parameters<typeof makePictureSetup>[0], "now">) {
  const setup = makePictureSetup({ ...input, now: Date.now() });
  const h = getHunt();
  if (save({ ...h, setups: [setup, ...h.setups] })) return setup;
  save(h);
  return null;
}

export function renameSetup(id: string, name: string) {
  const h = getHunt();
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  save({ ...h, setups: h.setups.map((s) => (s.id === id ? { ...s, name: clean } : s)) });
}

/** Only alert in these sessions (none = any time). */
export function setSetupSessions(id: string, sessions: SessionName[]) {
  const h = getHunt();
  save({
    ...h,
    setups: h.setups.map((s) =>
      s.id === id ? { ...s, sessions: sessions.length ? sessions : undefined } : s,
    ),
  });
}

/** Put a setup away (no longer watched, its history kept), or bring it back. */
export function archiveSetup(id: string, archived: boolean) {
  const h = getHunt();
  save({
    ...h,
    setups: h.setups.map((s) =>
      s.id === id ? { ...s, archivedAt: archived ? Date.now() : undefined } : s,
    ),
  });
}

export function removeSetup(id: string) {
  const h = getHunt();
  save({
    ...h,
    setups: h.setups.filter((s) => s.id !== id),
    matches: h.matches.filter((m) => m.setupId !== id),
  });
}

/** Adds matches not seen before (same setup + same candle = seen). Returns the new ones. */
export function addMatches(found: HuntMatch[]): HuntMatch[] {
  const h = getHunt();
  // One per moment: the closest of your setups, never the same candle twice.
  const { fresh, matches } = mergeMatches(found, h.matches, h.setups);
  if (fresh.length) save({ ...h, matches });
  return fresh;
}

export function setMatchStatus(id: string, status: MatchStatus) {
  const h = getHunt();
  save({ ...h, matches: h.matches.map((m) => (m.id === id ? { ...m, status } : m)) });
}

export function setMatchOutcome(id: string, outcome: Outcome, r: number) {
  const h = getHunt();
  save({ ...h, matches: h.matches.map((m) => (m.id === id ? { ...m, outcome, r } : m)) });
}

/**
 * Remembers a journal trade's entry as a setup: fetches the candles around
 * the moment you entered (on `interval`) and saves them with your direction.
 */
export async function rememberTrade(trade: {
  symbol: string;
  side: "buy" | "sell";
  openedAt: number;
  interval: string;
  /** What you drew for this trade (journal capture). */
  drawings?: Drawing[];
}): Promise<HuntSetup | null> {
  const spec = intervalSpec(trade.interval);
  if (!spec) return null;
  const start = bucketStart(trade.openedAt, spec.ms);
  type Row = [number, string, string, string, string, string];
  const rows = await fetchKlines<Row>(
    klinesUrl(trade.symbol, spec.api, {
      limit: WINDOW + MEASURE_MOST + 5,
      endTime: Math.min(Date.now(), start + MEASURE_MOST * spec.ms),
    }),
  );
  const bars: Bar[] = rows.map(([t, o, h, l, c]) => ({ t, o: +o, h: +h, l: +l, c: +c }));
  const direction: Direction = trade.side === "buy" ? "long" : "short";
  const setup = makeSetup({
    bars,
    index: bars.findIndex((b) => b.t === start),
    symbol: trade.symbol,
    interval: trade.interval,
    source: "chart",
    now: Date.now(),
    direction,
  });
  if (setup) addSetup({ ...setup, drawings: trade.drawings });
  return setup;
}

export function setHuntOn(on: boolean) {
  save({ ...getHunt(), on });
}

// Hunt's settings live in a pure module so the server reads them the same way.
export {
  HUNT_MIN_LIKELY_PREF,
  HUNT_MIN_RR_PREF,
  HUNT_POPUPS_PREF,
  HUNT_STOP_PCT_PREF,
  HUNT_STOP_PIPS_PREF,
  HUNT_STOP_RULE_PREF,
  HUNT_TREND_PREF,
} from "./hunt-prefs";
