/**
 * The order book (depth of market, "DOM") for day traders: how much is
 * waiting to be bought and sold at each price near the current one, from
 * Binance's partial-depth stream (`<symbol>@depth20@100ms`: the best 20
 * levels each side, as a whole snapshot every 100 ms, so there's no
 * diff-syncing to get wrong). Crypto only: our free forex feeds have no
 * order book, and we never invent one.
 *
 * Exchange data is untrusted (CLAUDE.md): `readDepth` keeps only levels that
 * are real positive numbers, in the right order, and drops a book whose best
 * bid is above its best ask. Pure; tested in order-book.test.ts. The feed is
 * depth-store.ts; the ladder on screen is order-book-panel.tsx.
 */

export type BookLevel = { price: number; size: number };
export type OrderBook = {
  /** Best (highest) first. */
  bids: BookLevel[];
  /** Best (lowest) first. */
  asks: BookLevel[];
};

/** Levels shown each side: enough to see the walls near the price, short enough to read. */
export const LADDER_LEVELS = 12;
/** A level this many times the typical size on screen is called out as a big order. */
export const BIG_ORDER_FACTOR = 3;

function readLevels(raw: unknown, max: number): BookLevel[] | null {
  if (!Array.isArray(raw)) return null;
  const out: BookLevel[] = [];
  for (const row of raw.slice(0, max)) {
    if (!Array.isArray(row) || row.length < 2) return null;
    const price = Number(row[0]);
    const size = Number(row[1]);
    if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || size < 0) return null;
    if (size > 0) out.push({ price, size });
  }
  return out;
}

/** A Binance partial-depth message as a book, or null if anything about it is off. */
export function readDepth(msg: unknown, max = LADDER_LEVELS): OrderBook | null {
  if (!msg || typeof msg !== "object") return null;
  const { bids: rawBids, asks: rawAsks } = msg as { bids?: unknown; asks?: unknown };
  const bids = readLevels(rawBids, max);
  const asks = readLevels(rawAsks, max);
  if (!bids || !asks || bids.length === 0 || asks.length === 0) return null;
  const falling = bids.every((l, i) => i === 0 || l.price < bids[i - 1].price);
  const rising = asks.every((l, i) => i === 0 || l.price > asks[i - 1].price);
  if (!falling || !rising || bids[0].price >= asks[0].price) return null;
  return { bids, asks };
}

export type LadderRow = {
  price: number;
  side: "ask" | "bid";
  size: number;
  /** 0..1, the bar's length: this level's size against the largest on screen. */
  share: number;
  big: boolean;
};

/** The ladder top to bottom: asks (highest first), then bids (highest first). */
export function ladderRows(book: OrderBook): LadderRow[] {
  const all = [...book.asks, ...book.bids];
  const largest = Math.max(...all.map((l) => l.size));
  const sorted = all.map((l) => l.size).sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length / 2)];
  const row = (l: BookLevel, side: "ask" | "bid"): LadderRow => ({
    price: l.price,
    side,
    size: l.size,
    share: largest > 0 ? l.size / largest : 0,
    big: typical > 0 && l.size >= typical * BIG_ORDER_FACTOR,
  });
  return [
    ...[...book.asks].reverse().map((l) => row(l, "ask")),
    ...book.bids.map((l) => row(l, "bid")),
  ];
}

/** Buyers' share of everything on screen (0..1): above a half, more is waiting to buy. */
export function buyShare(book: OrderBook): number {
  const sum = (ls: BookLevel[]) => ls.reduce((s, l) => s + l.size, 0);
  const b = sum(book.bids);
  const total = b + sum(book.asks);
  return total > 0 ? b / total : 0.5;
}

/**
 * Clicking a level gets an order ready there. Buying below the price you can
 * buy at now waits for the price to come down: a limit order. Buying above
 * it waits for the price to break up: a stop order. Selling is the mirror.
 * At exactly the current price, a limit.
 */
export function orderForLevel(
  side: "buy" | "sell",
  price: number,
  quote: { bid: number; ask: number },
): "limit" | "stop" {
  if (side === "buy") return price <= quote.ask ? "limit" : "stop";
  return price >= quote.bid ? "limit" : "stop";
}

/** A level's size, short enough for the ladder: 0.0042, 2.416, 18.3, 1.2K, 3.4M. */
export function formatSize(size: number): string {
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(1)}M`;
  if (size >= 1_000) return `${(size / 1_000).toFixed(1)}K`;
  if (size >= 100) return size.toFixed(0);
  if (size >= 10) return size.toFixed(1);
  if (size >= 1) return size.toFixed(3);
  return size.toPrecision(2);
}
