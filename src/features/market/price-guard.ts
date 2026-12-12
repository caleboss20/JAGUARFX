/**
 * The price guard: the last check before a live price reaches the paper
 * engine, where stops, targets and limit orders fill.
 *
 * Prices come from outside (Binance, Kraken, Yahoo), so one broken message
 * must never close a trade. A price passes only if it is a finite number
 * above zero and not an impossible jump from the last good price of that
 * market. A dropped price is simply skipped: the next good one carries on.
 *
 * The very first price of a market has nothing to compare with, so it needs
 * one more price that agrees with it before it's believed, unless the guard
 * was given a trusted starting point (`anchor`: our server's quote, or the
 * last candle the chart loaded).
 *
 * A real market can still gap (a flash crash, a reopening after a closed
 * tab). So if several dropped prices in a row agree with each other, the
 * market really is there: the guard accepts the new level instead of
 * blocking that market forever.
 *
 * Pure, with tests beside it (price-guard.test.ts). Used by live-store.ts;
 * candles for the catch-up and the server watcher go through `toBar`
 * (charting/bars.ts), the same check the chart uses.
 */

/**
 * The biggest move from one live price to the next that we believe at once.
 * Crypto: 20% (even big crashes take more than one tick). Forex and gold: 5%
 * (the 2019 yen flash crash was about 4% in minutes, not one tick).
 */
export const MAX_TICK_JUMP = { crypto: 0.2, forex: 0.05 } as const;

/** Agreeing prices needed before the first one is believed (when there's no anchor). */
export const FIRST_PRICE_CONFIRMATIONS = 2;

/** Dropped prices in a row that, agreeing with each other, prove a real new level. */
export const AGREEING_TO_MOVE = 3;

/** How close those dropped prices must be to each other to "agree" (1%). */
export const AGREE_WITHIN = 0.01;

export type MarketKind = keyof typeof MAX_TICK_JUMP;

export type PriceGuard = {
  /** True if this price may be used; false if it must be skipped. */
  accept: (price: unknown) => boolean;
  /** A trusted starting price (only used while the guard has none yet). */
  anchor: (price: unknown) => void;
  /** How many prices this guard has dropped (for the console warning). */
  dropped: () => number;
};

/** A number that can be a price at all: finite and above zero. */
export function isPossiblePrice(price: unknown): price is number {
  return typeof price === "number" && Number.isFinite(price) && price > 0;
}

/** One guard per market. Remembers the last good price and the latest dropped ones. */
export function createPriceGuard(kind: MarketKind): PriceGuard {
  let last: number | undefined;
  let held: number[] = [];
  let droppedCount = 0;
  const maxJump = MAX_TICK_JUMP[kind];

  const drop = () => {
    droppedCount += 1;
    return false;
  };

  return {
    accept(price) {
      if (!isPossiblePrice(price)) return drop();
      if (last !== undefined && Math.abs(price - last) / last <= maxJump) {
        last = price;
        held = [];
        return true;
      }
      // No reference yet, or an impossible jump: hold it. Enough of them
      // agreeing = this is where the market really is.
      const need = last === undefined ? FIRST_PRICE_CONFIRMATIONS : AGREEING_TO_MOVE;
      held = [...held, price].slice(-need);
      const lo = Math.min(...held);
      const hi = Math.max(...held);
      if (held.length === need && (hi - lo) / lo <= AGREE_WITHIN) {
        last = price;
        held = [];
        return true;
      }
      return drop();
    },
    anchor(price) {
      if (last === undefined && isPossiblePrice(price)) last = price;
    },
    dropped: () => droppedCount,
  };
}

/** Largest WebSocket message we read (Binance and Kraken send well under 2 KB). */
export const MAX_MESSAGE_CHARS = 64_000;

/** A WebSocket message as JSON, or null if it is too long or broken (never throws). */
export function readMessage(raw: unknown): unknown {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_CHARS) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
