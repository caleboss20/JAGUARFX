/** Hunt's timeframe rules: a style per setup, the bigger trend, and how far to measure. */
import { describe, expect, it } from "vitest";
import {
  againstTrend,
  higherTimeframe,
  measureCandles,
  styleOf,
  trendLine,
  trendOf,
  TREND_EMA,
} from "./timeframes";

const bars = (closes: number[]) =>
  closes.map((c, i) => ({ t: i, o: c, h: c + 0.5, l: c - 0.5, c }));

describe("a style per setup, from its own timeframe", () => {
  it("scalps, day trades and swings side by side", () => {
    expect(styleOf("1m")).toBe("scalp");
    expect(styleOf("5m")).toBe("scalp");
    expect(styleOf("15m")).toBe("day");
    expect(styleOf("1h")).toBe("day");
    expect(styleOf("4h")).toBe("swing");
    expect(styleOf("1d")).toBe("swing");
  });

  it("measures last time over more candles for slower styles", () => {
    expect(measureCandles("1m")).toBe(12);
    expect(measureCandles("15m")).toBe(24);
    expect(measureCandles("4h")).toBe(48);
  });

  it("checks each timeframe against the usual bigger one", () => {
    expect(higherTimeframe("1m")).toBe("15m");
    expect(higherTimeframe("5m")).toBe("1h");
    expect(higherTimeframe("15m")).toBe("4h");
    expect(higherTimeframe("4h")).toBe("1d");
    expect(higherTimeframe("1d")).toBe("1w");
    expect(higherTimeframe("1w")).toBeNull();
  });
});

describe("the bigger trend", () => {
  const n = TREND_EMA + 10;
  it("reads up, down and sideways", () => {
    expect(trendOf(bars(Array.from({ length: n }, (_, i) => 100 + i)))).toBe("up");
    expect(trendOf(bars(Array.from({ length: n }, (_, i) => 200 - i)))).toBe("down");
    expect(trendOf(bars(Array.from({ length: n }, (_, i) => 100 + (i % 2))))).toBe("sideways");
    expect(trendOf(bars([1, 2, 3]))).toBeUndefined();
  });

  it("only a trend the other way counts as against; sideways never blocks", () => {
    expect(againstTrend("long", "down")).toBe(true);
    expect(againstTrend("short", "up")).toBe(true);
    expect(againstTrend("long", "up")).toBe(false);
    expect(againstTrend("long", "sideways")).toBe(false);
    expect(againstTrend("short", undefined)).toBe(false);
  });

  it("says it plainly", () => {
    expect(trendLine("long", { label: "4h", trend: "up" })).toBe(
      "The 4h trend is up, the same way.",
    );
    expect(trendLine("short", { label: "1h", trend: "sideways" })).toBe(
      "The 1h trend is sideways.",
    );
  });
});
