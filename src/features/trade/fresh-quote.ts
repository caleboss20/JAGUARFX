/**
 * The price a market order fills at: the freshest one received when you
 * confirm, like a real broker filling at the price when your order arrives.
 *
 * Before 12 Dec 2026 the price was frozen when you clicked Buy or Sell, so
 * reading the confirm dialog for a few seconds filled you at an old price.
 * Now the order reads the newest bid / ask the moment it's placed. The best
 * bid / ask (book) is used while it's fresh; otherwise the last trade price,
 * which the feed-health checks already guard (a slow feed blocks orders).
 * Pure: tested in fresh-quote.test.ts.
 */
import type { Side } from "./order-math";
import { brokerQuote } from "./paper-account";

/** A book older than this isn't the market now: use the last trade price. */
export const BOOK_FRESH_MS = 2_000;

export type BookQuote = { bid: number; ask: number; at: number };

/** The freshest middle price: the book's while it's fresh, else the last trade. */
export function freshMid(
  book: BookQuote | undefined,
  lastTrade: number | undefined,
  now: number,
): number | undefined {
  if (book && now - book.at <= BOOK_FRESH_MS && book.bid > 0 && book.ask >= book.bid)
    return (book.bid + book.ask) / 2;
  return lastTrade !== undefined && lastTrade > 0 ? lastTrade : undefined;
}

export type MarketFill = { price: number } | { error: string };

/**
 * Where a market order fills now (buys at the ask, sells at the bid, with
 * Jaguar's spread), or why it can't: no price, or price already past the stop.
 */
export function marketFill(
  side: Side,
  symbol: string,
  stopLoss: number | undefined,
  book: BookQuote | undefined,
  lastTrade: number | undefined,
  /** Now (ms); tests pass a fixed time. */
  now = Date.now(),
): MarketFill {
  const mid = freshMid(book, lastTrade, now);
  if (mid === undefined)
    return { error: "No live price right now. Jaguar never fills an order at a guessed price." };
  const q = brokerQuote(mid, symbol);
  const price = side === "buy" ? q.ask : q.bid;
  if (stopLoss !== undefined && stopLoss > 0) {
    const past = side === "buy" ? stopLoss >= price : stopLoss <= price;
    if (past)
      return {
        error: `The price moved to ${price.toLocaleString("en-US", { maximumFractionDigits: 5 })} while you confirmed, past your stop loss. Nothing was placed: set a new stop and try again.`,
      };
  }
  return { price };
}
