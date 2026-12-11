import { describe, expect, it } from "vitest";
import { missedEvents, type MidCandle } from "./catch-up";

const M = 60_000;
const q = (mid: number) => ({ bid: mid - 1, ask: mid + 1 }); // a 2-point spread
const c = (min: number, open: number, high: number, low: number, close: number): MidCandle => ({
  time: min * M,
  open,
  high,
  low,
  close,
});

// Your screenshot: a buy at 49,917 with its stop at 49,493. Price falls through
// the stop at 18:50, keeps falling, then climbs back.
const buy = { id: "b", side: "buy" as const, stopLoss: 49_493, takeProfit: 50_993, from: 0 };

describe("catching up on missed prices", () => {
  it("closes at the stop on the candle that touched it, not later", () => {
    const candles = [
      c(1, 49_900, 49_950, 49_700, 49_720),
      c(2, 49_720, 49_730, 49_480, 49_500), // touches the stop (bid 49,479)
      c(3, 49_500, 49_510, 48_850, 48_900),
      c(4, 48_900, 49_600, 48_880, 49_550),
    ];
    const ev = missedEvents(candles, M, [], [buy], q);
    expect(ev).toEqual([{ kind: "exit", id: "b", at: 2 * M, price: 49_493, reason: "stop-loss" }]);
  });

  it("fills at the open when price gapped past the stop", () => {
    const ev = missedEvents([c(1, 49_300, 49_400, 49_200, 49_250)], M, [], [buy], q);
    expect(ev[0]).toMatchObject({ reason: "stop-loss", price: 49_299 }); // the bid at the open
  });

  it("takes the stop first when one candle touches both", () => {
    const ev = missedEvents([c(1, 49_900, 51_100, 49_400, 50_000)], M, [], [buy], q);
    expect(ev[0]).toMatchObject({ reason: "stop-loss" });
  });

  it("hits the target", () => {
    const ev = missedEvents([c(1, 49_900, 51_100, 49_800, 51_000)], M, [], [buy], q);
    expect(ev[0]).toMatchObject({ reason: "take-profit", price: 50_993 });
  });

  it("ignores candles from before the stop was last moved", () => {
    const moved = { ...buy, stopLoss: 49_800, from: 3 * M };
    const candles = [c(1, 49_900, 49_950, 49_700, 49_900), c(3, 49_900, 49_950, 49_850, 49_900)];
    expect(missedEvents(candles, M, [], [moved], q)).toEqual([]);
  });

  it("fills a pending order, then checks its stop from the next candle", () => {
    const limit = {
      id: "o",
      side: "buy" as const,
      type: "limit" as const,
      price: 100,
      stopLoss: 95,
      takeProfit: 110,
      from: 0,
    };
    const candles = [c(1, 104, 105, 99, 101), c(2, 101, 102, 94, 96)];
    const ev = missedEvents(candles, M, [limit], [], q);
    expect(ev).toEqual([
      { kind: "fill", id: "o", at: 1 * M, price: 100 },
      { kind: "exit", id: "o", at: 2 * M, price: 95, reason: "stop-loss" },
    ]);
  });

  it("a sell stop order triggers on the way down", () => {
    const sellStop = {
      id: "s",
      side: "sell" as const,
      type: "stop" as const,
      price: 100,
      stopLoss: 105,
      from: 0,
    };
    const ev = missedEvents([c(1, 102, 103, 98, 99)], M, [sellStop], [], q);
    expect(ev[0]).toMatchObject({ kind: "fill", price: 100 });
  });
});

describe("take profit in parts, while Jaguar wasn't watching", () => {
  // A long from 100, stop 90 (1R = 10), half at 110, stop to entry after it.
  const split = {
    id: "s",
    side: "buy" as const,
    stopLoss: 90,
    takeProfit: 130,
    from: 0,
    entry: 100,
    parts: [{ price: 110 }],
    beAfterFirst: true,
  };

  it("banks the part at its level, then the stop at entry closes the rest", () => {
    const ev = missedEvents([c(1, 100, 112, 99, 111), c(2, 111, 111, 95, 96)], M, [], [split], q);
    expect(ev).toEqual([
      { kind: "part", id: "s", index: 0, at: M, price: 110 },
      // Before this fix the whole trade closed at the original stop, 90.
      { kind: "exit", id: "s", at: 2 * M, price: 100, reason: "stop-loss" },
    ]);
  });

  it("the stop wins when one candle touches both the stop and a part", () => {
    const ev = missedEvents([c(1, 100, 112, 88, 100)], M, [], [split], q);
    expect(ev).toEqual([{ kind: "exit", id: "s", at: M, price: 90, reason: "stop-loss" }]);
  });

  it("moves the stop to entry only from the next candle", () => {
    // Reaches the part and dips to 99 in the same candle: the stop (still 90) isn't hit.
    const ev = missedEvents([c(1, 100, 112, 99, 105)], M, [], [split], q);
    expect(ev).toEqual([{ kind: "part", id: "s", index: 0, at: M, price: 110 }]);
  });

  it("never changes the trade it was given", () => {
    missedEvents([c(1, 100, 112, 99, 111)], M, [], [split], q);
    expect(split.parts[0]).toEqual({ price: 110 });
  });
});
