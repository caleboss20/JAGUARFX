/**
 * The chart's candles as a file: time, open, high, low, close for every
 * candle loaded on the chart, so you can study them in Excel, Google Sheets
 * or a notebook (TradingView's "chart data export"). Written with our CSV
 * writer (lib/export/csv.ts), which guards against formula injection.
 * Pure, tested in candles-export.test.ts; the chart's right-click menu
 * saves it.
 */
import type { Table } from "@/lib/export/table";

export type ExportBar = { t: number; o: number; h: number; l: number; c: number };

/** One row per candle, oldest first; times in UTC so the file reads the same anywhere. */
export function candlesTable(bars: readonly ExportBar[], market: string, interval: string): Table {
  return {
    title: `${market} ${interval}`,
    header: ["Time (UTC)", "Open", "High", "Low", "Close"],
    rows: [...bars]
      .sort((a, b) => a.t - b.t)
      .filter((b) => [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite))
      .map((b) => [new Date(b.t).toISOString().replace("T", " ").slice(0, 19), b.o, b.h, b.l, b.c]),
  };
}

/** "jaguar-BTCUSD-5m-candles.csv": letters, digits and dashes only. */
export function candlesFileName(market: string, interval: string): string {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9]/g, "");
  return `jaguar-${safe(market)}-${safe(interval)}-candles.csv`;
}
