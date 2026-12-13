import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/export/csv";
import { candlesFileName, candlesTable } from "./candles-export";

describe("candles export", () => {
  it("writes one row per candle, oldest first, in UTC", () => {
    const t = Date.UTC(2026, 11, 13, 5, 0);
    const table = candlesTable(
      [
        { t: t + 300_000, o: 2, h: 3, l: 1, c: 2.5 },
        { t, o: 1, h: 2, l: 0.5, c: 2 },
      ],
      "BTC/USD",
      "5m",
    );
    expect(table.rows).toEqual([
      ["2026-12-13 05:00:00", 1, 2, 0.5, 2],
      ["2026-12-13 05:05:00", 2, 3, 1, 2.5],
    ]);
    expect(toCsv(table)).toContain("Time (UTC),Open,High,Low,Close");
  });

  it("leaves out a broken candle instead of writing nonsense", () => {
    expect(candlesTable([{ t: 0, o: NaN, h: 1, l: 1, c: 1 }], "X", "1m").rows).toEqual([]);
  });

  it("names the file safely", () => {
    expect(candlesFileName("BTC/USD", "5m")).toBe("jaguar-BTCUSD-5m-candles.csv");
    expect(candlesFileName("../x", "1h")).toBe("jaguar-x-1h-candles.csv");
  });
});
