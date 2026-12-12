/**
 * Wider spreads around big news and the daily rollover, like a real broker.
 *
 * Real brokers widen the spread when liquidity thins out: in the minutes
 * around a high-impact report (NFP, CPI, rate decisions) and at the 5pm New
 * York rollover, when banks settle the day. Typical standard accounts go from
 * about 1 pip to 3-10 pips on EUR/USD at news, more on crosses and gold. Jaguar
 * charges the same, so practice prepares you for the real thing (the founder,
 * 12 Dec 2026). A tight stop can be hit by the spread alone; that's the lesson.
 *
 * Pure: `spreadWidening` decides from the market, the moment and the calendar.
 * paper-account.ts spreadFor applies it, so the same rule runs in all three
 * places trades are handled (live ticks, catch-up and the server watcher) as
 * long as each passes the moment it is pricing (catch-up.ts passes each
 * candle's time).
 *
 * The calendar comes from setSpreadNews: the browser sets it when the
 * calendar loads (news-watcher.tsx), the server at the start of each watcher
 * run (/api/watch). Without a calendar, only the rollover widens.
 */
import { affects, currenciesFor, type CalendarEvent } from "@/features/news/calendar";
import { marketInfo, newYorkTime } from "@/features/market/symbols";

/** The spread widens this long before a high-impact report... */
export const NEWS_BEFORE_MS = 2 * 60_000;
/** ...and stays wide this long after it. */
export const NEWS_AFTER_MS = 3 * 60_000;

/** Major forex pairs (one side is the US dollar). */
export const NEWS_SPREAD_MAJOR = 5;
/** Cross pairs (no US dollar) and gold: thinner books, wider jumps. */
export const NEWS_SPREAD_CROSS = 8;
/** Crypto: the exchange's own order book barely widens; the cost is mostly slippage. */
export const NEWS_SPREAD_CRYPTO = 2;
/** Forex and gold at the daily rollover. */
export const ROLLOVER_SPREAD = 3;
/** The rollover window, in New York minutes of the day: 16:58 to 17:05. */
const ROLLOVER_FROM_MIN = 16 * 60 + 58;
const ROLLOVER_TO_MIN = 17 * 60 + 5;

export type SpreadEvent = Pick<CalendarEvent, "at" | "currency" | "impact" | "title">;

export type Widening =
  | { factor: 1 }
  | { factor: number; why: "news"; event: SpreadEvent }
  | { factor: number; why: "rollover" };

let newsEvents: SpreadEvent[] = [];

/** The calendar the spread follows (high-impact events only are kept). */
export function setSpreadNews(events: SpreadEvent[]) {
  newsEvents = events.filter((e) => e.impact === "high" && Number.isFinite(e.at));
}

/** How many times wider than normal big news makes this market's spread. */
export function newsFactor(symbol: string): number {
  const m = marketInfo(symbol);
  if (m?.kind !== "forex") return NEWS_SPREAD_CRYPTO;
  const cross = "cross" in m && !!m.cross;
  const gold = symbol.startsWith("XAU");
  return cross || gold ? NEWS_SPREAD_CROSS : NEWS_SPREAD_MAJOR;
}

/** Is it the daily rollover in New York (forex and gold only)? */
export function atRollover(symbol: string, at: number): boolean {
  if (marketInfo(symbol)?.kind !== "forex") return false;
  const ny = newYorkTime(at);
  const min = ny.getUTCHours() * 60 + ny.getUTCMinutes();
  return min >= ROLLOVER_FROM_MIN && min < ROLLOVER_TO_MIN;
}

/** A high-impact report for this market whose window covers this moment. */
export function newsAt(
  symbol: string,
  at: number,
  events: SpreadEvent[] = newsEvents,
): SpreadEvent | undefined {
  const currencies = currenciesFor(symbol);
  return events.find(
    (e) =>
      e.impact === "high" &&
      at >= e.at - NEWS_BEFORE_MS &&
      at < e.at + NEWS_AFTER_MS &&
      affects(e, currencies),
  );
}

/** How much wider the spread is at this moment, and why (the larger reason wins). */
export function spreadWidening(
  symbol: string,
  at: number,
  events: SpreadEvent[] = newsEvents,
): Widening {
  const event = newsAt(symbol, at, events);
  const news = event ? newsFactor(symbol) : 1;
  const rollover = atRollover(symbol, at) ? ROLLOVER_SPREAD : 1;
  if (event && news >= rollover) return { factor: news, why: "news", event };
  if (rollover > 1) return { factor: rollover, why: "rollover" };
  return { factor: 1 };
}

/** The next high-impact report for this market from `at` (for the heads-up). */
export function nextNewsFor(
  symbol: string,
  at: number,
  events: SpreadEvent[] = newsEvents,
): SpreadEvent | undefined {
  const currencies = currenciesFor(symbol);
  return events
    .filter((e) => e.at + NEWS_AFTER_MS > at && affects(e, currencies))
    .sort((a, b) => a.at - b.at)[0];
}
