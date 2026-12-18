import { describe, expect, it } from "vitest";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { priceInR, replayOf, withLivePrice } from "./replay-trade";

const closed = {
  id: "1",
  symbol: "BTCUSDT",
  side: "buy",
  size: 1,
  entry: 100,
  stopLoss: 100,
  initialStopLoss: 98,
  openedAt: 1,
  closedAt: 2,
  exit: 104,
  pnl: 4,
  fees: 0,
  reason: "manual",
} as ClosedTrade;

it("draws the stop the trade opened with, not where it was moved", () => {
  expect(replayOf(closed)).toMatchObject({
    stop: 98,
    target: null,
    exits: [{ label: "Exit", price: 104, won: true }],
  });
});

it("says how far a price is in R, for buys and sells", () => {
  expect(priceInR({ side: "buy", entry: 100, stop: 98 }, 104)).toBe(2);
  expect(priceInR({ side: "sell", entry: 100, stop: 102 }, 104)).toBe(-2);
  expect(priceInR({ side: "buy", entry: 100, stop: null }, 104)).toBeNull();
  expect(priceInR({ side: "buy", entry: 100, stop: 100 }, 104)).toBeNull();
});

describe("the live price", () => {
  const bar = { time: 0, open: 10, high: 12, low: 9, close: 11, volume: 1 };
  it("grows only the newest candle", () => {
    const [first, last] = withLivePrice([bar, { ...bar, time: 1 }], 13);
    expect(first).toBe(bar);
    expect(last).toMatchObject({ open: 10, high: 13, low: 9, close: 13 });
  });
  it("changes nothing without a price or candles", () => {
    const bars = [bar];
    expect(withLivePrice(bars, undefined)).toBe(bars);
    expect(withLivePrice([], 5)).toEqual([]);
  });
});
