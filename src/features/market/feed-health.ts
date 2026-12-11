/**
 * Is the live price feed telling the truth right now?
 *
 * On a slow or hanging connection prices don't just stop: they arrive late,
 * in bursts, sometimes with pieces missing. Shown as if they were live, the
 * candles and P&L keep moving, but they're minutes behind, and a stop that
 * was really hit can be skipped. So every feed is watched for:
 *   - silence: no message for a few seconds (Binance trades or Kraken's
 *     once-a-second heartbeat),
 *   - delay: Binance stamps each trade with its time; if trades arrive more
 *     than a few seconds after they happened (against this computer's usual
 *     gap, so a wrong clock doesn't matter), they're late,
 *   - holes: Binance numbers every trade; a jump means trades were missed,
 *   - the browser saying it's offline.
 *
 * While a feed is "slow", the trading engine ignores its prices and the
 * screen is paused. When it's healthy again, the time it was slow is a GAP,
 * replayed from the exchange's real candles before live prices count again
 * (paper-engine onPrice + catchUpMissed). Pure state, no React here; the
 * hook lives in live-store.ts.
 */

/**
 * Where a market's live prices come from: the Binance or Kraken WebSocket, or
 * "server", our /api/forex/prices asked every few seconds (pairs with no
 * live exchange feed, like USD/JPY).
 */
export type FeedSource = "binance" | "kraken" | "server";

/**
 * How strict to be. Some networks deliver prices in bursts: a second or two
 * of nothing, then a handful at once. That's normal and harmless (no price
 * is lost), so a short pause or one late burst never counts as slow; only a
 * real hang or a lag that lasts does.
 */
/** No message for this long: the connection has hung. */
export const SILENT_MS = 6_000;
/**
 * The server source is asked every 3 seconds, not streamed, and the tab skips
 * asking while hidden: it may stay quiet longer before that means trouble.
 */
export const SILENT_MS_SERVER = 15_000;
/** Trades arriving this much later than usual: lagging... */
export const LATE_MS = 4_000;
/** ...and still lagging after this long (one late burst isn't a slow connection). */
export const LATE_HOLD_MS = 3_000;
/** The usual gap (clock offset + normal latency) is re-learned over this window. */
const BASE_WINDOW_MS = 5 * 60_000;

type Feed = {
  /** When the last message arrived (this computer's clock). */
  lastMsgAt: number;
  /** Last moment the feed was known good: prices up to here were real and on time. */
  goodAt: number;
  /** Is it slow right now, and since when. */
  slowSince?: number;
  /** Smallest (arrival − trade time) seen: this computer's normal offset. */
  base?: number;
  baseNext?: number;
  baseAt: number;
  /** Arrival delay of the latest timed message, above the normal offset. */
  lateBy: number;
  /** Since when every message has been late (undefined: on time). */
  lateSince?: number;
  connected: boolean;
};

const feeds: Record<FeedSource, Feed> = {
  binance: { lastMsgAt: 0, goodAt: 0, baseAt: 0, lateBy: 0, connected: false },
  kraken: { lastMsgAt: 0, goodAt: 0, baseAt: 0, lateBy: 0, connected: false },
  server: { lastMsgAt: 0, goodAt: 0, baseAt: 0, lateBy: 0, connected: false },
};
const silentFor = (source: FeedSource) => (source === "server" ? SILENT_MS_SERVER : SILENT_MS);

/** Markets with a hole in their prices: from when (last good moment), until replayed. */
const gaps = new Map<string, number>();
let online = true;

/** A message arrived. `sentAt` = the exchange's own time stamp, when it has one. */
export function feedMessage(source: FeedSource, now: number, sentAt?: number) {
  const f = feeds[source];
  f.lastMsgAt = now;
  f.connected = true;
  if (sentAt !== undefined && Number.isFinite(sentAt)) {
    const d = now - sentAt;
    // Learn the normal offset: the smallest gap in the last few minutes.
    if (now - f.baseAt > BASE_WINDOW_MS) {
      f.base = f.baseNext ?? d;
      f.baseNext = d;
      f.baseAt = now;
    }
    f.baseNext = Math.min(f.baseNext ?? d, d);
    f.base = Math.min(f.base ?? d, d);
    f.lateBy = d - f.base;
    if (f.lateBy > LATE_MS) f.lateSince ??= now;
    else f.lateSince = undefined;
  }
}

export function feedConnected(source: FeedSource, connected: boolean) {
  feeds[source].connected = connected;
}

export function setOnline(value: boolean) {
  online = value;
}

/** A hole in one market's prices (Binance trade numbers jumped). */
export function markGap(symbol: string, from: number) {
  gaps.set(symbol, Math.min(gaps.get(symbol) ?? from, from));
}

function isSlow(source: FeedSource, now: number) {
  const f = feeds[source];
  const lagging = f.lateSince !== undefined && now - f.lateSince >= LATE_HOLD_MS;
  return !online || !f.connected || now - f.lastMsgAt > silentFor(source) || lagging;
}

/**
 * Re-check every feed (call about once a second, and on every message).
 * Returns true when any feed changed between slow and healthy.
 */
export function updateFeeds(now: number, symbolsOf: (s: FeedSource) => string[]): boolean {
  let changed = false;
  for (const source of Object.keys(feeds) as FeedSource[]) {
    const f = feeds[source];
    if (!f.lastMsgAt) continue; // never connected yet: nothing to judge
    const slow = isSlow(source, now);
    if (slow && f.slowSince === undefined) {
      f.slowSince = now;
      changed = true;
    } else if (!slow && f.slowSince !== undefined) {
      // Healthy again: everything since the last good moment must be replayed.
      for (const s of symbolsOf(source)) markGap(s, f.goodAt || f.slowSince);
      f.slowSince = undefined;
      changed = true;
    }
    if (!slow) f.goodAt = now - f.lateBy;
  }
  return changed;
}

/** Is this source slow at this very moment (checked on every price, not once a second)? */
export function sourceSlowNow(source: FeedSource, now: number): boolean {
  return feeds[source].lastMsgAt > 0 && isSlow(source, now);
}

/** Is this source slow right now (and since when)? */
export function sourceSlowSince(source: FeedSource): number | undefined {
  return feeds[source].slowSince;
}

/** Prices for this market can't be trusted until replayed from this moment (or undefined). */
export function gapFrom(symbol: string): number | undefined {
  return gaps.get(symbol);
}

/** The gap was replayed from real candles: live prices count again. */
export function clearGap(symbol: string, upTo: number) {
  const from = gaps.get(symbol);
  if (from !== undefined && from <= upTo) gaps.delete(symbol);
}

export function allGaps(): Map<string, number> {
  return gaps;
}

/** For tests. */
export function resetFeeds() {
  for (const f of Object.values(feeds))
    Object.assign(f, {
      lastMsgAt: 0,
      goodAt: 0,
      slowSince: undefined,
      base: undefined,
      baseNext: undefined,
      baseAt: 0,
      lateBy: 0,
      lateSince: undefined,
      connected: false,
    });
  gaps.clear();
  online = true;
}

/** The market on the Trade chart right now (its feed matters even with no open trades). */
let viewed: string | null = null;
export function setViewedSymbol(symbol: string | null) {
  viewed = symbol;
}
export function viewedSymbol(): string | null {
  return viewed;
}
