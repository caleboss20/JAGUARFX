/**
 * Which candles the minute watcher (/api/watch) fetches, and which account
 * uses which. Pure: tested in watch-fetch-plan.test.ts.
 *
 * The watcher checks every account in one run and fetches each market once.
 * Saved accounts are written by browsers, so anyone can edit their own, and
 * the plan must hold up against a hostile one:
 *
 *  - Only markets Jaguar knows are fetched (`marketInfo`). A made-up name is
 *    never sent to a provider, so one account can't flood Binance with
 *    hundreds of requests until it blocks our server and everyone's stops.
 *  - Each account gets candles sized for ITS OWN gap. One fetch per market
 *    AND candle size, so an account claiming a trade from 1970 gets its own
 *    hourly fetch and can't turn everyone else's minute candles into hours
 *    (which would check their stops less precisely).
 */
import { marketInfo } from "@/features/market/symbols";

const MIN = 60_000;

/** Candle sizes the watcher uses: minutes for a short gap, bigger so one fetch stays small. */
export const WATCH_TIERS = [
  /** Up to 16 hours: 960 one-minute candles, one page from the provider. */
  { interval: "1m", barMs: MIN, upTo: 16 * 60 * MIN },
  /** Up to 10 days: 960 fifteen-minute candles. */
  { interval: "15m", barMs: 15 * MIN, upTo: 10 * 1440 * MIN },
  /** Longer (a laptop off for weeks): hourly candles. */
  { interval: "1h", barMs: 60 * MIN, upTo: Infinity },
] as const;

export type WatchTier = (typeof WATCH_TIERS)[number];

/** The candle size for a window from `from` to `now`. */
export function watchTier(from: number, now: number): WatchTier {
  const gap = now - from;
  return WATCH_TIERS.find((t) => gap <= t.upTo) ?? WATCH_TIERS[WATCH_TIERS.length - 1];
}

/** One fetch: a market at one candle size, from the earliest moment any account needs. */
export type WatchFetch = { symbol: string; tier: WatchTier; from: number };

/** A market an account needs checked, from a moment (open trades, pending orders, helper rates). */
export type WatchNeed = { symbol: string; from: number };

/**
 * Plan the fetches for every account. `needs[i]` are account i's markets.
 * Returns the fetches by key, and for each account which fetch key serves
 * each of its markets. Unknown markets and impossible moments get no fetch:
 * that account's trade in them simply isn't checked (as when a provider is down).
 */
export function planWatchFetches(
  needs: WatchNeed[][],
  now: number,
): { fetches: Map<string, WatchFetch>; uses: Map<string, string>[] } {
  const fetches = new Map<string, WatchFetch>();
  const uses = needs.map((list) => {
    // One candle size per account (its earliest moment), so all its markets line up.
    const known = list.filter(
      (n) => marketInfo(n.symbol) !== undefined && Number.isFinite(n.from) && n.from <= now,
    );
    const earliest = Math.min(...known.map((n) => n.from));
    const tier = watchTier(earliest, now);
    const use = new Map<string, string>();
    for (const n of known) {
      const key = `${n.symbol}|${tier.interval}`;
      const f = fetches.get(key);
      fetches.set(key, { symbol: n.symbol, tier, from: Math.min(f?.from ?? Infinity, n.from) });
      use.set(n.symbol, key);
    }
    return use;
  });
  return { fetches, uses };
}

/**
 * Most open trades plus pending orders one account may have for the watcher
 * to check it. No real trader comes near this; an account edited to hold
 * thousands would slow the run for everyone, so it's skipped and logged.
 */
export const WATCH_ITEM_LIMIT = 500;

/** Is this saved account too big to watch (see WATCH_ITEM_LIMIT)? */
export function tooBigToWatch(s: { positions?: unknown; pending?: unknown }): boolean {
  const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return count(s.positions) + count(s.pending) > WATCH_ITEM_LIMIT;
}
