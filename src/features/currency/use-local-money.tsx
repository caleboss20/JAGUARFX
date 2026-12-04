"use client";
/**
 * Your own currency in the browser:
 *   useLocalCurrency()  the chosen code ("GHS"), "auto" guessed from your
 *                       device's region, or none
 *   <LocalMoney usd />  "≈ GH₵7,500", or nothing when there's no currency
 *                       or no rate yet
 * Rates come from /api/fx once a session (kept for 12 hours in this browser).
 */
import { useSyncExternalStore } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { formatLocal, guessCurrency } from "./currency";

const PREF = "jaguar-local-currency";
const RATES_KEY = "jaguar-fx-rates";
const MAX_AGE = 12 * 3_600_000;

type Rates = { rates: Record<string, number>; at: number };
let rates: Rates | null = null;
let loading = false;
const listeners = new Set<() => void>();

function readRates(): Rates | null {
  if (rates) return rates;
  try {
    const saved = JSON.parse(localStorage.getItem(RATES_KEY) ?? "null") as Rates | null;
    if (saved?.rates) rates = saved;
  } catch {}
  if (!loading && (!rates || Date.now() - rates.at > MAX_AGE)) {
    loading = true;
    fetch("/api/fx")
      .then((r) => (r.ok ? (r.json() as Promise<Rates>) : null))
      .then((d) => {
        if (d?.rates) {
          rates = { rates: d.rates, at: Date.now() };
          try {
            localStorage.setItem(RATES_KEY, JSON.stringify(rates));
          } catch {}
          listeners.forEach((l) => l());
        }
      })
      .catch(() => {})
      .finally(() => {
        loading = false;
      });
  }
  return rates;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The rate table (null on the server and until it arrives). */
export function useRates(): Rates | null {
  return useSyncExternalStore(subscribe, readRates, () => null);
}

/** "auto" (from your device), "off", or a currency code. */
export function useCurrencyPref() {
  return useLocalPref<string>(PREF, "auto");
}

/** The currency to show, or undefined (US dollar country, turned off, or unknown region). */
export function useLocalCurrency(): string | undefined {
  const [pref] = useCurrencyPref();
  const locale = useSyncExternalStore(
    () => () => {},
    () => navigator.language,
    () => "",
  );
  if (pref === "off") return undefined;
  return pref === "auto" ? guessCurrency(locale) : pref;
}

/** A formatter for your currency, or null when there's nothing to show. */
export function useLocalMoney(): ((usd: number) => string) | null {
  const code = useLocalCurrency();
  const r = useRates();
  const rate = code ? r?.rates[code] : undefined;
  if (!code || !rate) return null;
  return (usd: number) => formatLocal(usd, code, rate);
}

/** "≈ GH₵7,500" next to a dollar amount; nothing when there's no local currency. */
export function LocalMoney({ usd, className }: { usd: number; className?: string }) {
  const fmt = useLocalMoney();
  if (!fmt) return null;
  return <span className={className}>≈ {fmt(usd)}</span>;
}
