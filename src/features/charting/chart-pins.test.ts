import { describe, expect, it } from "vitest";
import { candleOf, clearestBox, snapToCandle } from "./chart-pins";

const MINUTE = 60_000;
const candles = [0, 5, 10].map((m) => ({ time: m * 60 }));

describe("pins on a chart", () => {
  it("finds the candle a moment falls in", () => {
    expect(candleOf(candles, 5 * MINUTE, 5 * MINUTE)).toBe(1);
    expect(candleOf(candles, 9 * MINUTE, 5 * MINUTE)).toBe(1);
    expect(candleOf(candles, 14 * MINUTE, 5 * MINUTE)).toBe(2);
  });
  it("shows none for a moment before the chart, or that a replay hasn't reached", () => {
    expect(candleOf(candles, -1, 5 * MINUTE)).toBeNull();
    expect(candleOf(candles, 15 * MINUTE, 5 * MINUTE)).toBeNull();
    expect(candleOf([], 0, 5 * MINUTE)).toBeNull();
  });
  it("counts the newest monthly candle as still open", () => {
    expect(candleOf(candles, 500 * MINUTE, 0)).toBe(2);
  });
  it("puts the words where they hide the fewest candles, and stays there unless it is worth it", () => {
    const box = (left: number) => ({ left, top: 0, width: 10, height: 10 });
    const column = (x: number) => ({ x, top: 5, bottom: 8 });
    const boxes = [box(0), box(20)];
    expect(clearestBox(boxes, [column(1), column(2), column(21)])).toBe(1);
    expect(clearestBox(boxes, [{ x: 1, top: 11, bottom: 20 }])).toBe(0);
    expect(clearestBox(boxes, [column(1), column(2)], 0)).toBe(0);
    expect(clearestBox(boxes, [column(1), column(2), column(3)], 0)).toBe(1);
  });
  it("snaps to the candle's own price only when the click was near", () => {
    const candle = { time: 0, open: 10, high: 20, low: 5, close: 15 };
    expect(snapToCandle(candle, 19.6, 0.5)).toBe(20);
    expect(snapToCandle(candle, 12.6, 0.5)).toBe(12.6);
    expect(snapToCandle(candle, 12, 5)).toBe(10);
  });
});
