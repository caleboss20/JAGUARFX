"use client";
/**
 * Your indicator alerts, saved in this browser (and in your account by cloud
 * sync, which is how the server knows them). The rules are in
 * indicator-alerts.ts; the server's copy of the check is in
 * server-indicator-alerts.ts.
 *
 * useIndicatorRings() is the open tab's check: a few seconds after each
 * candle closes it fetches the charts your alerts watch and reports what rang.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { takeLive } from "@/features/cloud/live-keys";
import { closedBarsFrom } from "@/features/hunt/hunt-scan";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { bucketStart, intervalSpec } from "@/features/market/symbols";
import {
  ALERT_BARS,
  chartOf,
  INDICATOR_ALERTS_KEY,
  isWaiting,
  markRung,
  MAX_INDICATOR_ALERTS,
  parseAlerts,
  ringsOn,
  ringWords,
  type IndicatorAlert,
  type IndicatorRule,
} from "./indicator-alerts";

const EMPTY: IndicatorAlert[] = [];
let cache: IndicatorAlert[] | null = null;
const listeners = new Set<() => void>();

function load(): IndicatorAlert[] {
  try {
    return parseAlerts(localStorage.getItem(INDICATOR_ALERTS_KEY));
  } catch {
    return [];
  }
}

function getAlerts(): IndicatorAlert[] {
  if (typeof window === "undefined") return EMPTY;
  return (cache ??= load());
}

/** Saves a change, worked out from the newest saved list (another tab may have changed it). */
function change(next: (list: IndicatorAlert[]) => IndicatorAlert[]) {
  cache = next(load());
  try {
    localStorage.setItem(INDICATOR_ALERTS_KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: the alerts last for this visit only.
  }
  listeners.forEach((l) => l());
}

function reread() {
  cache = load();
  listeners.forEach((l) => l());
}

// The server marks an alert as rung while no tab is open, and another device
// can add one: take the newer copy in without reloading the page.
if (typeof window !== "undefined") takeLive((key) => key === INDICATOR_ALERTS_KEY, reread);

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === INDICATOR_ALERTS_KEY) reread();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useIndicatorAlerts(): IndicatorAlert[] {
  return useSyncExternalStore(subscribe, getAlerts, () => EMPTY);
}

/** Adds an alert. False when the list is full. */
export function addIndicatorAlert(
  symbol: string,
  interval: string,
  rule: IndicatorRule,
  repeat: boolean,
): boolean {
  if (load().length >= MAX_INDICATOR_ALERTS) return false;
  const alert: IndicatorAlert = {
    id: `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    symbol,
    interval,
    rule,
    ...(repeat ? { repeat } : {}),
    createdAt: Date.now(),
  };
  change((list) => [...list, alert]);
  return true;
}

export function removeIndicatorAlert(id: string) {
  change((list) => list.filter((a) => a.id !== id));
}

/** Waits for it to happen again, from now. */
export function rearmIndicatorAlert(id: string) {
  change((list) =>
    list.map((a) => (a.id === id ? { ...a, createdAt: Date.now(), rangAt: undefined } : a)),
  );
}

/** How often the tab looks whether a candle has closed. */
const LOOK_MS = 15_000;

export type IndicatorRing = { alert: IndicatorAlert; title: string; body: string };

/** Calls `onRing` for each alert that rings while this tab is open. */
export function useIndicatorRings(onRing: (ring: IndicatorRing) => void) {
  const alerts = useIndicatorAlerts();
  const charts = [...new Set(alerts.filter(isWaiting).map(chartOf))].sort().join(",");
  const latestOnRing = useRef(onRing);
  useEffect(() => {
    latestOnRing.current = onRing;
  });

  useEffect(() => {
    if (!charts) return;
    const checked = new Map<string, number>(); // chart -> the last closed candle looked at
    let stopped = false;
    let looking = false;

    const lookAt = async (chart: string) => {
      const [symbol, interval] = chart.split("|");
      const spec = intervalSpec(interval);
      if (!spec) return;
      const lastClosed = bucketStart(Date.now(), spec.ms) - spec.ms;
      if (checked.get(chart) === lastClosed) return;
      const rows = await fetchKlines<(string | number)[]>(
        klinesUrl(symbol, spec.api, { limit: ALERT_BARS }),
      );
      if (stopped) return;
      const now = Date.now();
      const bars = closedBarsFrom(rows, spec.ms, now);
      // The provider may be a moment behind (or the market closed): look again next time.
      if (bars.at(-1)?.t !== lastClosed) return;
      checked.set(chart, lastClosed);
      // Read fresh from storage, so two open tabs don't both ring.
      const rung = load().flatMap((alert) => {
        const candle = chartOf(alert) === chart ? ringsOn(alert, bars, now) : null;
        return candle === null ? [] : [{ alert, candle }];
      });
      if (!rung.length) return;
      const marks = rung.map((r) => ({ id: r.alert.id, candle: r.candle }));
      change((list) => markRung(list, marks));
      for (const { alert } of rung)
        latestOnRing.current({ alert, ...ringWords(alert, bars.at(-1)!.c) });
    };

    const look = async () => {
      if (looking) return; // a slow connection: let the last look finish
      looking = true;
      for (const chart of charts.split(",")) {
        if (stopped) break;
        // No connection for a moment: the next look tries again.
        await lookAt(chart).catch(() => {});
      }
      looking = false;
    };
    void look();
    const id = window.setInterval(look, LOOK_MS);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [charts]);
}
