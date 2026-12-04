"use client";
/**
 * Price alerts: "tell me when BTC gets to 80,000".
 *
 * Each alert remembers which side of the price it was set on. An alert set
 * ABOVE the price rings when the price rises to it; one set BELOW rings when
 * the price falls to it. It rings once, then moves to "Rung" (it doesn't keep
 * ringing every tick).
 *
 * Saved in localStorage, so alerts survive reloads. They are checked against
 * live prices while Jaguar is open in a tab (any page of the app): a website
 * can't watch prices once it's closed.
 *
 * Read with usePriceAlerts() (useSyncExternalStore: server render and
 * hydration see an empty list, the saved list applies right after).
 */
import { useSyncExternalStore } from "react";

export type PriceAlert = {
  id: string;
  symbol: string;
  price: number;
  /** Which way the price has to move to reach it, decided when it's set. */
  direction: "above" | "below";
  note?: string;
  createdAt: number;
  /** Set once it has rung. */
  triggeredAt?: number;
  /** The live price at the moment it rang. */
  triggeredPrice?: number;
};

export const PRICE_ALERTS_KEY = "jaguar-price-alerts";
/** Rung alerts kept in the list (newest first) before the oldest drop off. */
const KEEP_RUNG = 20;

/** Above or below the price right now? (A level equal to the price counts as above.) */
export const directionFor = (target: number, current: number): PriceAlert["direction"] =>
  target >= current ? "above" : "below";

/** Has the price reached this alert's level? */
export function reached(a: Pick<PriceAlert, "price" | "direction">, price: number) {
  return a.direction === "above" ? price >= a.price : price <= a.price;
}

/**
 * Check every waiting alert against the latest prices. Pure: returns the new
 * list (rung ones stamped) and the alerts that just rang.
 */
export function checkAlerts(
  alerts: PriceAlert[],
  priceOf: (symbol: string) => number | undefined,
  now: number,
): { next: PriceAlert[]; rang: PriceAlert[] } {
  const rang: PriceAlert[] = [];
  const next = alerts.map((a) => {
    if (a.triggeredAt) return a;
    const p = priceOf(a.symbol);
    if (p === undefined || !reached(a, p)) return a;
    const done = { ...a, triggeredAt: now, triggeredPrice: p };
    rang.push(done);
    return done;
  });
  return { next: rang.length ? trimRung(next) : alerts, rang };
}

/** Keep every waiting alert and only the newest KEEP_RUNG rung ones. */
function trimRung(list: PriceAlert[]) {
  const rung = list
    .filter((a) => a.triggeredAt)
    .sort((a, b) => b.triggeredAt! - a.triggeredAt!)
    .slice(0, KEEP_RUNG);
  const keep = new Set(rung.map((a) => a.id));
  return list.filter((a) => !a.triggeredAt || keep.has(a.id));
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

const EMPTY: PriceAlert[] = [];
let cache: PriceAlert[] | null = null;
const listeners = new Set<() => void>();

function load(): PriceAlert[] {
  try {
    const raw = localStorage.getItem(PRICE_ALERTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as PriceAlert[]) : [];
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.price > 0 && a.symbol) : [];
  } catch {
    return [];
  }
}

export function getPriceAlerts(): PriceAlert[] {
  if (typeof window === "undefined") return EMPTY;
  if (!cache) cache = load();
  return cache;
}

function save(next: PriceAlert[]) {
  cache = next;
  try {
    localStorage.setItem(PRICE_ALERTS_KEY, JSON.stringify(next));
  } catch {
    // storage full / blocked: alerts last for this visit only
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab added, moved or rang an alert: pick it up here too.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== PRICE_ALERTS_KEY) return;
    cache = load();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePriceAlerts(): PriceAlert[] {
  return useSyncExternalStore(subscribe, getPriceAlerts, () => EMPTY);
}

export function onPriceAlertsChange(listener: () => void) {
  return subscribe(listener);
}

export function addPriceAlert(symbol: string, price: number, current: number, note?: string) {
  const alert: PriceAlert = {
    id: `pa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    symbol,
    price,
    direction: directionFor(price, current),
    note: note?.trim() || undefined,
    createdAt: Date.now(),
  };
  save([...getPriceAlerts(), alert]);
  return alert;
}

/** Move a waiting alert (dragged on the chart or edited); its side is decided again. */
export function movePriceAlert(id: string, price: number, current: number) {
  save(
    getPriceAlerts().map((a) =>
      a.id === id ? { ...a, price, direction: directionFor(price, current) } : a,
    ),
  );
}

export function removePriceAlert(id: string) {
  save(getPriceAlerts().filter((a) => a.id !== id));
}

/** Set a rung alert again, at the same level, against today's price. */
export function rearmPriceAlert(id: string, current: number) {
  save(
    getPriceAlerts().map((a) =>
      a.id === id
        ? {
            ...a,
            direction: directionFor(a.price, current),
            triggeredAt: undefined,
            triggeredPrice: undefined,
          }
        : a,
    ),
  );
}

export function clearRungAlerts() {
  save(getPriceAlerts().filter((a) => !a.triggeredAt));
}

/**
 * Check the saved alerts against live prices; saves and returns the ones that
 * just rang. Reads storage fresh first, so two open tabs don't both ring.
 */
export function ringDueAlerts(priceOf: (symbol: string) => number | undefined): PriceAlert[] {
  cache = load();
  const { next, rang } = checkAlerts(cache, priceOf, Date.now());
  if (rang.length) save(next);
  return rang;
}
