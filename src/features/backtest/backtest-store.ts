"use client";
/**
 * Saved backtests (this browser only, like the rest of Jaguar for now). Each
 * session keeps its market, timeframe, where the replay is up to, its own
 * practice balance and every trade, so you can stop and carry on later. It is
 * completely separate from the paper account.
 */
import { asList } from "@/lib/stored";
import { useSyncExternalStore } from "react";
import { markPracticeDay } from "@/features/dashboard/streak";
import type { BtOpen, BtPending, BtTrade } from "./backtest-engine";
import type { BtChallenge } from "./backtest-challenge";

export type Session = {
  id: string;
  name: string;
  symbol: string;
  interval: string;
  /** Timeframe of the optional second chart. */
  interval2?: string;
  /** Where the replay started (ms). */
  startAt: number;
  /** Older sessions: time (UNIX seconds) of the last candle revealed. */
  cursor: number;
  /**
   * Everything up to this moment (UNIX seconds) is revealed: the end of the
   * last candle shown. Kept as a time, so the timeframe can change mid-replay.
   */
  until?: number;
  balance: number;
  riskPct: number;
  /** A fixed dollar risk per trade instead of riskPct, if set. */
  riskUsd?: number;
  /** Default target, as reward : risk (2 = 1:2). 0 = no target. */
  rr: number;
  createdAt: number;
  updatedAt: number;
  open: BtOpen[];
  /** Limit / stop orders waiting for price. */
  pending?: BtPending[];
  trades: BtTrade[];
  /** Charge the spread (and a firm's commission) like a real broker (backtest-costs.ts). */
  costs?: boolean;
  /** Practising a prop-firm challenge on these candles (backtest-challenge.ts). */
  challenge?: BtChallenge;
};

const KEY = "jaguar-backtests-v1";
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Session[] } = { raw: null, value: [] };
let memory: string | null = null; // when storage is blocked

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

export function getSessions(): Session[] {
  const raw = readRaw();
  if (raw !== cache.raw) {
    let value: Session[] = [];
    try {
      const parsed = raw ? JSON.parse(raw) : [];
      value = asList<Session>(parsed);
    } catch {
      value = [];
    }
    cache = { raw, value };
  }
  return cache.value;
}

function commit(list: Session[]) {
  const raw = JSON.stringify(list);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    memory = raw;
  }
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: Session[] = [];

export function useSessions(): Session[] {
  return useSyncExternalStore(subscribe, getSessions, () => EMPTY);
}

export function saveSession(s: Session) {
  const list = getSessions();
  const old = list.find((x) => x.id === s.id);
  const count = (x?: Session) => (x ? x.trades.length + x.open.length : 0);
  // A new backtest trade counts as practice for your daily streak.
  if (count(s) > count(old)) markPracticeDay();
  const next = { ...s, updatedAt: Date.now() };
  commit(
    list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? next : x)) : [next, ...list],
  );
}

export function deleteSession(id: string) {
  commit(getSessions().filter((s) => s.id !== id));
}

export const newId = () => Math.random().toString(36).slice(2, 10);
