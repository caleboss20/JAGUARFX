/**
 * Catching up on prices Jaguar didn't see.
 *
 * Practice trades are checked in the browser, on live prices. A real broker
 * keeps checking on its servers even when your laptop sleeps, the tab is in
 * the background or the connection drops. So whenever Jaguar comes back, it
 * fetches the candles it missed and replays them, in order, with the same
 * rules as live trading:
 *
 *   - a pending order fills on the candle where price reached it (at its
 *     price; at the candle's open if price opened beyond it);
 *   - a limit order's stop counts on the candle that filled it too: price
 *     passes the entry before it can reach a stop beyond it;
 *   - an open trade's stop or target closes it on the candle where price
 *     touched it, at that level and that time. Stop first when one candle
 *     touches both (we can't see inside a candle: the cautious choice). A
 *     candle that opens past the stop fills at its open, like a real gap.
 *
 *   - take profit in parts: each part closes on the candle that reached its
 *     level, at that level (a "part" event). A part reached on the same candle
 *     as the stop counts only if the stop wasn't touched (the cautious
 *     reading), and "stop to breakeven after the first part" applies from the
 *     next candle (we can't see the order inside a candle).
 *
 * Only candles that START after a trade was last checked count (opened,
 * levels moved, or last live price), so moving your stop never re-checks old
 * prices against the new level. Pure function: tested in catch-up.test.ts.
 */
import { exitFill, pendingFill } from "./order-math";
import { partHit } from "./split-targets";

/** A split take-profit, as catch-up needs it: each part's level, and which are done. */
export type CatchParts = {
  entry?: number;
  parts?: { price: number; done?: boolean }[];
  beAfterFirst?: boolean;
};

/** The parts fields of a position or pending order (nothing when it has none). */
export function catchParts(x: {
  entry?: number;
  price?: number;
  parts?: { price: number; done?: unknown; manual?: boolean }[];
  beAfterFirst?: boolean;
}): CatchParts {
  if (!x.parts?.length) return {};
  return {
    // A pending order's entry is its price until it fills (the fill sets the real one).
    entry: x.entry ?? x.price,
    // Parts closed by hand are done for catch-up too: they have no level to wait for.
    parts: x.parts.map((p) => ({ price: p.price, done: !!p.done || !!p.manual })),
    beAfterFirst: x.beAfterFirst,
  };
}

export type MidCandle = { time: number; open: number; high: number; low: number; close: number };
type Quote = { bid: number; ask: number };

export type CatchOrder = CatchParts & {
  id: string;
  side: "buy" | "sell";
  type: "limit" | "stop";
  price: number;
  stopLoss: number;
  takeProfit?: number;
  /** Don't look at candles that start before this (ms). */
  from: number;
};
export type CatchPosition = CatchParts & {
  id: string;
  side: "buy" | "sell";
  stopLoss: number;
  takeProfit?: number;
  from: number;
};

export type CatchEvent =
  | { kind: "fill"; id: string; at: number; price: number }
  /** Part `index` of a split take-profit closed at its level. */
  | { kind: "part"; id: string; index: number; at: number; price: number }
  | { kind: "exit"; id: string; at: number; price: number; reason: "stop-loss" | "take-profit" };

/**
 * What would have happened over these candles (oldest first, `time` = open
 * time in ms, prices are mid prices; `quote` turns one into bid / ask at
 * that candle's time, so a news or rollover spread applies only then).
 */
export function missedEvents(
  candles: MidCandle[],
  barMs: number,
  orders: CatchOrder[],
  positions: CatchPosition[],
  quote: (mid: number, at: number) => Quote,
): CatchEvent[] {
  const events: CatchEvent[] = [];
  const waiting = [...orders];
  // Copies: parts are marked done as they close, never in the caller's objects.
  const open: CatchPosition[] = positions.map((p) => ({
    ...p,
    parts: p.parts?.map((x) => ({ ...x })),
  }));

  for (const c of candles) {
    // ---- Stops and targets of trades already open before this candle ----
    for (let i = open.length - 1; i >= 0; i--) {
      const p = open[i];
      if (c.time < p.from) continue;
      const buy = p.side === "buy";
      // Opened past a level: fills at the open (a gap), like live trading.
      let hit = exitFill(p, quote(c.open, c.time));
      let breakevenNext = false;
      if (!hit) {
        const worst = quote(buy ? c.low : c.high, c.time);
        const best = quote(buy ? c.high : c.low, c.time);
        const stop = exitFill(p, worst);
        if (stop?.reason === "stop-loss") hit = { price: p.stopLoss, reason: "stop-loss" };
        else {
          // Parts reached on this candle close at their own levels, in order.
          p.parts?.forEach((part, index) => {
            if (part.done || !partHit(p.side, part.price, best)) return;
            const first = !p.parts!.some((x) => x.done);
            part.done = true;
            events.push({ kind: "part", id: p.id, index, at: c.time, price: part.price });
            if (first && p.beAfterFirst) breakevenNext = true;
          });
          const target = exitFill(p, best);
          if (target?.reason === "take-profit") hit = target;
        }
      }
      // Stop to breakeven after the first part: from the next candle on, and only ever tighter.
      if (!hit && breakevenNext && p.entry !== undefined) {
        const tighter = buy ? p.entry > p.stopLoss : p.entry < p.stopLoss;
        if (tighter) p.stopLoss = p.entry;
      }
      if (hit) {
        events.push({ kind: "exit", id: p.id, at: c.time, price: hit.price, reason: hit.reason });
        open.splice(i, 1);
      }
    }

    // ---- Pending orders ----
    for (let i = waiting.length - 1; i >= 0; i--) {
      const o = waiting[i];
      if (c.time < o.from) continue;
      let price = pendingFill(o, quote(c.open, c.time));
      if (price === null) {
        // Buy limits and sell stops trigger on the way down; buy stops and sell limits on the way up.
        const down = (o.side === "buy") === (o.type === "limit");
        if (pendingFill(o, quote(down ? c.low : c.high, c.time)) !== null) price = o.price;
      }
      if (price !== null) {
        events.push({ kind: "fill", id: o.id, at: c.time, price });
        waiting.splice(i, 1);
        if (o.type === "limit") {
          // A limit fills on the way towards its stop (a buy limit as price falls), so
          // price passed the entry before it could reach the stop: if this candle went
          // on to the stop, the trade was stopped out here, not on a later candle.
          const sameCandle = stopOnFillCandle(o, c, quote);
          if (sameCandle !== null) {
            events.push({
              kind: "exit",
              id: o.id,
              at: c.time,
              price: sameCandle,
              reason: "stop-loss",
            });
            continue;
          }
        }
        // Its stop and target count from the next candle on.
        open.push({
          id: o.id,
          side: o.side,
          stopLoss: o.stopLoss,
          takeProfit: o.takeProfit,
          from: c.time + barMs,
          ...(o.parts
            ? { entry: price, parts: o.parts.map((x) => ({ ...x })), beAfterFirst: o.beAfterFirst }
            : {}),
        });
      }
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

/**
 * Where a limit order's stop closed it on the candle that filled it, or null
 * if that candle never reached the stop. Fills at the stop, or at the open
 * when the candle already opened past it (a gap: never better than reality).
 */
function stopOnFillCandle(
  o: { side: "buy" | "sell"; stopLoss: number },
  c: MidCandle,
  quote: (mid: number, at: number) => Quote,
): number | null {
  const buy = o.side === "buy";
  const atOpen = exitFill({ side: o.side, stopLoss: o.stopLoss }, quote(c.open, c.time));
  if (atOpen) return atOpen.price;
  const worst = quote(buy ? c.low : c.high, c.time);
  return exitFill({ side: o.side, stopLoss: o.stopLoss }, worst) ? o.stopLoss : null;
}
