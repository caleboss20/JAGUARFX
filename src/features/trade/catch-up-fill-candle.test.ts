/**
 * The candle that fills a limit order can also hit its stop. Price has to
 * pass the limit before it reaches a stop beyond it, so when that candle's
 * low (buy) or high (sell) reaches the stop, the trade was stopped out on
 * that candle: never left open to the next one.
 */
import { describe, expect, it } from "vitest";
import { missedEvents, type MidCandle } from "./catch-up";

const MIN = 60_000;
const exact = (mid: number) => ({ bid: mid, ask: mid });
const order = (side: "buy" | "sell", price: number, stopLoss: number, takeProfit?: number) => ({
  id: "o1",
  side,
  type: "limit" as const,
  price,
  stopLoss,
  takeProfit,
  from: 0,
});

describe("a limit order filled and stopped on the same candle", () => {
  it("buy limit: the candle falls through the limit and the stop", () => {
    const candles: MidCandle[] = [
      { time: 0, open: 101, high: 101, low: 98, close: 100.5 }, // through 100, then 99
      { time: MIN, open: 100.5, high: 103, low: 100.4, close: 102 }, // back up: must not matter
    ];
    const e = missedEvents(candles, MIN, [order("buy", 100, 99, 102)], [], exact);
    expect(e).toEqual([
      { kind: "fill", id: "o1", at: 0, price: 100 },
      { kind: "exit", id: "o1", at: 0, price: 99, reason: "stop-loss" },
    ]);
  });

  it("sell limit: the candle rises through the limit and the stop", () => {
    const candles: MidCandle[] = [{ time: 0, open: 99, high: 102, low: 99, close: 100 }];
    const e = missedEvents(candles, MIN, [order("sell", 100, 101)], [], exact);
    expect(e.map((x) => x.kind)).toEqual(["fill", "exit"]);
    expect(e[1]).toMatchObject({ price: 101, reason: "stop-loss" });
  });

  it("a candle that doesn't reach the stop leaves the trade open", () => {
    const candles: MidCandle[] = [{ time: 0, open: 101, high: 101, low: 99.5, close: 100 }];
    const e = missedEvents(candles, MIN, [order("buy", 100, 99)], [], exact);
    expect(e.map((x) => x.kind)).toEqual(["fill"]);
  });
});
