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
 *   - an open trade's stop or target closes it on the candle where price
 *     touched it, at that level and that time. Stop first when one candle
 *     touches both (we can't see inside a candle: the cautious choice). A
 *     candle that opens past the stop fills at its open, like a real gap.
 *
 * Only candles that START after a trade was last checked count (opened,
 * levels moved, or last live price), so moving your stop never re-checks old
 * prices against the new level. Pure function: tested in catch-up.test.ts.
 */
import { exitFill, pendingFill } from "./order-math";

export type MidCandle = { time: number; open: number; high: number; low: number; close: number };
type Quote = { bid: number; ask: number };

export type CatchOrder = {
  id: string;
  side: "buy" | "sell";
  type: "limit" | "stop";
  price: number;
  stopLoss: number;
  takeProfit?: number;
  /** Don't look at candles that start before this (ms). */
  from: number;
};
export type CatchPosition = {
  id: string;
  side: "buy" | "sell";
  stopLoss: number;
  takeProfit?: number;
  from: number;
};

export type CatchEvent =
  | { kind: "fill"; id: string; at: number; price: number }
  | { kind: "exit"; id: string; at: number; price: number; reason: "stop-loss" | "take-profit" };

/**
 * What would have happened over these candles (oldest first, `time` = open
 * time in ms, prices are mid prices; `quote` turns one into bid / ask).
 */
export function missedEvents(
  candles: MidCandle[],
  barMs: number,
  orders: CatchOrder[],
  positions: CatchPosition[],
  quote: (mid: number) => Quote,
): CatchEvent[] {
  const events: CatchEvent[] = [];
  const waiting = [...orders];
  const open = positions.map((p) => ({ ...p }));

  for (const c of candles) {
    // ---- Stops and targets of trades already open before this candle ----
    for (let i = open.length - 1; i >= 0; i--) {
      const p = open[i];
      if (c.time < p.from) continue;
      const buy = p.side === "buy";
      // Opened past a level: fills at the open (a gap), like live trading.
      let hit = exitFill(p, quote(c.open));
      if (!hit) {
        const worst = quote(buy ? c.low : c.high);
        const best = quote(buy ? c.high : c.low);
        const stop = exitFill(p, worst);
        if (stop?.reason === "stop-loss") hit = { price: p.stopLoss, reason: "stop-loss" };
        else {
          const target = exitFill(p, best);
          if (target?.reason === "take-profit") hit = target;
        }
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
      let price = pendingFill(o, quote(c.open));
      if (price === null) {
        // Buy limits and sell stops trigger on the way down; buy stops and sell limits on the way up.
        const down = (o.side === "buy") === (o.type === "limit");
        if (pendingFill(o, quote(down ? c.low : c.high)) !== null) price = o.price;
      }
      if (price !== null) {
        events.push({ kind: "fill", id: o.id, at: c.time, price });
        waiting.splice(i, 1);
        // Its stop and target count from the next candle on.
        open.push({
          id: o.id,
          side: o.side,
          stopLoss: o.stopLoss,
          takeProfit: o.takeProfit,
          from: c.time + barMs,
        });
      }
    }
  }
  return events.sort((a, b) => a.at - b.at);
}
