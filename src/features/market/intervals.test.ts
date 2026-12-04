import { describe, expect, it } from "vitest";
import { bucketStart, intervalSpec, mergeCandles, normalizeInterval } from "./symbols";

describe("timeframes", () => {
  it("knows the standard ones", () => {
    expect(intervalSpec("15m")).toMatchObject({
      api: "15m",
      factor: 1,
      ms: 900_000,
      custom: false,
    });
    expect(intervalSpec("1s")).toMatchObject({ cryptoOnly: true });
    expect(intervalSpec("3M")).toMatchObject({ api: "1M", factor: 3, months: 3, ms: 0 });
  });
  it("builds custom ones from the biggest candle that fits", () => {
    expect(intervalSpec("7m")).toMatchObject({
      api: "1m",
      factor: 7,
      label: "7m",
      name: "7 minutes",
    });
    expect(intervalSpec("45m")).toMatchObject({ api: "15m", factor: 3 });
    expect(intervalSpec("10m")).toMatchObject({ api: "5m", factor: 2 });
    expect(intervalSpec("2d")).toMatchObject({ api: "1d", factor: 2, label: "2D" });
    expect(intervalSpec("5s")).toMatchObject({ api: "1s", factor: 5, cryptoOnly: true });
    expect(intervalSpec("90m")).toMatchObject({ api: "30m", factor: 3 });
  });
  it("rejects nonsense", () => {
    expect(intervalSpec("0m")).toBeNull();
    expect(intervalSpec("abc")).toBeNull();
    expect(intervalSpec("100w")).toBeNull();
    expect(normalizeInterval("7D")).toBe("7d");
  });
  it("custom candles start fresh each day (UTC)", () => {
    const day = 86_400_000;
    const sevenMin = 7 * 60_000;
    // 1 day = 205 full 7m candles + 5 minutes: the next day still starts at 00:00.
    expect(bucketStart(day + 60_000, sevenMin)).toBe(day);
    expect(bucketStart(day - 60_000, sevenMin)).toBe(day - 5 * 60_000);
    expect(bucketStart(3 * 900_000 + 5, 900_000)).toBe(3 * 900_000);
  });
  it("merges small candles into big ones", () => {
    const m = 60_000;
    const rows: [number, string, string, string, string, string][] = [
      [0, "1", "3", "1", "2", "10"],
      [m, "2", "5", "2", "4", "5"],
      [2 * m, "4", "4", "0.5", "1", "1"],
    ];
    expect(mergeCandles(rows, 2 * m)).toEqual([
      [0, "1", "5", "1", "4", "15"],
      [2 * m, "4", "4", "0.5", "1", "1"],
    ]);
  });
});
