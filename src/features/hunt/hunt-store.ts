"use client";
/**
 * Hunt's memory: your remembered setups and what Hunt spotted, saved in this
 * browser (localStorage) and shared live between the chart, the alert card
 * and the Hunt page (useSyncExternalStore, synced across tabs too).
 */
import { useSyncExternalStore } from "react";
import { makeSetup, type Bar, type HuntMatch, type HuntSetup, type MatchStatus } from "./hunt";

const SETUPS_KEY = "jaguar-hunt-setups";
const MATCHES_KEY = "jaguar-hunt-matches";
const ON_KEY = "jaguar-hunt-on";
/** Matches kept (newest first). */
const KEEP_MATCHES = 60;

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

function save(next: State) {
  cache = next;
  try {
    localStorage.setItem(SETUPS_KEY, JSON.stringify(next.setups));
    localStorage.setItem(MATCHES_KEY, JSON.stringify(next.matches));
    localStorage.setItem(ON_KEY, String(next.on));
  } catch {
    // Storage full: kept for this visit only.
  }
  listeners.forEach((l) => l());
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
): HuntSetup | null {
  const setup = makeSetup({
    bars,
    index: bars.findIndex((b) => b.t === time),
    symbol,
    interval,
    source,
    now: Date.now(),
  });
  if (setup) addSetup(setup);
  return setup;
}

export function renameSetup(id: string, name: string) {
  const h = getHunt();
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  save({ ...h, setups: h.setups.map((s) => (s.id === id ? { ...s, name: clean } : s)) });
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
  const seen = new Set(h.matches.map((m) => `${m.setupId}|${m.time}`));
  const fresh = found.filter((m) => !seen.has(`${m.setupId}|${m.time}`));
  if (fresh.length)
    save({ ...h, matches: [...fresh, ...h.matches].slice(0, KEEP_MATCHES) });
  return fresh;
}

export function setMatchStatus(id: string, status: MatchStatus) {
  const h = getHunt();
  save({ ...h, matches: h.matches.map((m) => (m.id === id ? { ...m, status } : m)) });
}

export function setHuntOn(on: boolean) {
  save({ ...getHunt(), on });
}
