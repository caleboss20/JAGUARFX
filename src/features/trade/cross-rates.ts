/**
 * Helper rates for cross pairs at a moment in the past.
 *
 * GBP/JPY's profit is in yen and becomes dollars with USD/JPY (symbols.ts
 * quoteToUsd). Live, the latest USD/JPY price is used. When a stop or target
 * is replayed from candles (catch-up.ts in the app, server-watch.ts on the
 * server), the dollar amount must use USD/JPY at that same minute, so both
 * places give the same result as a broker would have. This module turns the
 * helper market's candles into a rate source for one moment. Pure.
 */
import { helperOf, type RateSource } from "@/features/market/symbols";
import type { MidCandle } from "./catch-up";

/**
 * The furthest a helper candle may be from the moment it prices. Candles are
 * fetched for the same window, so a normal gap is one candle; this allows for
 * a weekend or a provider's missing hour, never more.
 */
export const MAX_RATE_GAP_MS = 3 * 86_400_000;

/** Candles of each market, as the watchers fetch them. */
export type CandlesBySymbol = Map<string, { candles: MidCandle[] }>;

/**
 * The helper's price at `at`: the close of the last candle that started at or
 * before it, or else the first one after it (at most MAX_RATE_GAP_MS away).
 * Undefined when there is nothing close enough: the caller waits, never guesses.
 */
export function rateAt(candles: MidCandle[], at: number): number | undefined {
  if (!candles.length) return undefined;
  // Binary search: the last candle with time <= at (candles are in time order).
  let lo = 0;
  let hi = candles.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= at) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const c = found >= 0 ? candles[found] : candles[0];
  if (Math.abs(at - c.time) > MAX_RATE_GAP_MS) return undefined;
  return c.close > 0 ? c.close : undefined;
}

/** A rate source for one moment, from fetched candles (for symbols.ts withRates). */
export function ratesAt(prices: CandlesBySymbol, at: number): RateSource {
  return (symbol) => {
    const p = prices.get(symbol);
    return p ? rateAt(p.candles, at) : undefined;
  };
}

/** The markets whose candles a replay needs: the traded ones and their helpers. */
export function withHelpers(symbols: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const s of symbols) {
    out.add(s);
    const via = helperOf(s);
    if (via) out.add(via);
  }
  return [...out];
}

/**
 * Do these helper candles price moment `atMs`? The rate must exist and the
 * candles must reach that moment (within one candle of `barMs`): a backtest
 * running ahead of its helper history waits instead of using an old rate.
 */
export function coversAt(candles: MidCandle[], atMs: number, barMs: number): boolean {
  const last = candles[candles.length - 1];
  return !!last && last.time + barMs > atMs - barMs && rateAt(candles, atMs) !== undefined;
}
