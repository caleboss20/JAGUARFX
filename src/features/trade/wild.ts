"use client";
/**
 * Wild mode: paper money treated like real money.
 *
 *   - A Wild account starts with what you'd really deposit ($10 to $100,000),
 *     and says where that money would come from and how long it took to save.
 *   - Switched on, resets still work, but every one stays on your record.
 *   - Locked (3 taps on the lock), there's no way back: no reset, no top-up,
 *     no delete, no switching it off. Ever.
 *   - Blown (lost 90%), it costs what you earned: your streak starts again.
 *
 * This file keeps the record (blown and reset Wild accounts) and the dialog's
 * open / closed state. The account flags live with the accounts in
 * paper-engine.ts.
 */
import { useSyncExternalStore } from "react";

/** Wild deposits: any size from $10 to $100,000. Big is allowed; it just has to feel big. */
export const REAL_DEPOSITS = [
  10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000,
] as const;

/** Where the Wild money would come from in real life. */
export const MONEY_SOURCES = ["Savings", "My salary", "Family or a gift", "A prop firm"] as const;
export type MoneySource = (typeof MONEY_SOURCES)[number];

/** How long it took (or would take) to save it, in months. */
export const SAVE_MONTHS = [1, 3, 6, 12, 24, 60] as const;

/** "about 12 months of saving", or the prop-firm line. */
export function moneyInLife(source: MoneySource, months: number) {
  if (source === "A prop firm") return "a prop firm's money: lose it, and the firm takes it back";
  if (months >= 60) return "5 years or more of saving";
  if (months >= 12) return `${months / 12 === 1 ? "a year" : `${months / 12} years`} of saving`;
  return `${months === 1 ? "a month" : `${months} months`} of saving`;
}
/** An account is blown when it has this share of its start left (and nothing open). */
export const BLOWN_SHARE = 0.1;
/** Taps on the lock before it locks for good. */
export const LOCK_TAPS = 3;

export type WildRecordEntry = {
  id: string;
  name: string;
  startingBalance: number;
  /** When it became a Wild account (ms). */
  since: number;
  /** When it was blown or reset (ms). */
  endedAt: number;
  /** Blown, started again (reset), left Wild mode, or graduated to Apex (a win). */
  how: "blown" | "reset" | "left" | "graduated";
  finalBalance: number;
  locked: boolean;
  /** Set for Apex accounts (otherwise Wild). */
  level?: "apex";
};

const KEY = "jaguar-wild-record";
const EMPTY: WildRecordEntry[] = [];
let cache: { raw: string | null; list: WildRecordEntry[] } = { raw: null, list: EMPTY };
const listeners = new Set<() => void>();

function readRaw() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function getWildRecord(): WildRecordEntry[] {
  const raw = readRaw();
  if (raw !== cache.raw) {
    let list: WildRecordEntry[] = [];
    try {
      const v = raw ? JSON.parse(raw) : [];
      list = Array.isArray(v) ? v : [];
    } catch {}
    cache = { raw, list };
  }
  return cache.list;
}

export function addWildRecord(e: Omit<WildRecordEntry, "id">) {
  const next = [{ ...e, id: Math.random().toString(36).slice(2, 10) }, ...getWildRecord()];
  try {
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, 50)));
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useWildRecord(): WildRecordEntry[] {
  return useSyncExternalStore(subscribe, getWildRecord, () => EMPTY);
}

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Whole days between two times, at least 1. */
export const daysBetween = (from: number, to: number) =>
  Math.max(1, Math.round((to - from) / 86_400_000));

/** One plain line for the record, e.g. "Main: blown in 9 days ($500 down to $41)". */
export function recordLine(entry: WildRecordEntry) {
  const e = entry.level === "apex" ? { ...entry, name: `${entry.name} (Apex)` } : entry;
  const days = daysBetween(e.since, e.endedAt);
  const span = `${days} day${days === 1 ? "" : "s"}`;
  if (e.how === "blown")
    return `${e.name}: blown in ${span} (${money(e.startingBalance)} down to ${money(e.finalBalance)})`;
  if (e.how === "graduated")
    return `${e.name}: graduated to Apex after ${span} (${money(e.startingBalance)} grown to ${money(e.finalBalance)})`;
  if (e.how === "left")
    return `${e.name}: left Wild mode after ${span}, at ${money(e.finalBalance)}`;
  return `${e.name}: started again after ${span} (${money(e.startingBalance)} at ${money(e.finalBalance)})`;
}

// ---------------------------------------------------------------------------
// The Wild mode dialog (opened from the account menus)
// ---------------------------------------------------------------------------

let dialogOpen = false;
const dialogListeners = new Set<() => void>();

export function openWildMode() {
  dialogOpen = true;
  dialogListeners.forEach((l) => l());
}

export function closeWildMode() {
  dialogOpen = false;
  dialogListeners.forEach((l) => l());
}

export function useWildModeOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      dialogListeners.add(l);
      return () => dialogListeners.delete(l);
    },
    () => dialogOpen,
    () => false,
  );
}
