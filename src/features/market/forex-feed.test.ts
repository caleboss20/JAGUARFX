import { describe, expect, it, vi } from "vitest";

// forex-feed is server-only; the guard package throws outside Next's server build.
vi.mock("server-only", () => ({}));
const { chainOpens, krakenCovers, pickWindow, trimSpikes } = await import("./forex-feed");
type KlineRow = import("./forex-feed").KlineRow;

type Row = [number, string, string, string, string, string];
const row = (t: number, o: number, h: number, l: number, c: number): Row => [
  t,
  String(o),
  String(h),
  String(l),
  String(c),
  "0",
];

describe("chainOpens", () => {
  it("starts each candle where the last one closed", () => {
    const out = chainOpens([row(1, 1.1, 1.1, 1.1, 1.1), row(2, 1.2, 1.2, 1.2, 1.2)]);
    expect(out[1]).toEqual(row(2, 1.1, 1.2, 1.1, 1.2));
  });
});

describe("trimSpikes", () => {
  // A calm market moving 1 pip per candle, with one stray trade.
  const calm = Array.from({ length: 30 }, (_, i) => {
    const o = 0.662 + (i % 2) * 0.0001;
    const c = 0.662 + ((i + 1) % 2) * 0.0001;
    return row(i, o, Math.max(o, c) + 0.00005, Math.min(o, c) - 0.00005, c);
  });
  it("cuts a wick that shoots far away", () => {
    const rows = calm.map((r) => [...r] as Row);
    rows[10][2] = "0.703";
    const high = Number(trimSpikes(rows)[10][2]);
    expect(high).toBeLessThan(0.6635);
    expect(high).toBeGreaterThanOrEqual(0.6621);
  });
  it("replaces a close that jumps far from its neighbours", () => {
    const rows = calm.map((r) => [...r] as Row);
    rows[12][4] = "0.70";
    expect(Number(trimSpikes(rows)[12][4])).toBeCloseTo(0.662, 3);
  });
  it("leaves normal candles alone", () => {
    expect(trimSpikes(calm).map((r) => r.slice(1, 5).map(Number))).toEqual(
      calm.map((r) => r.slice(1, 5).map(Number)),
    );
  });
});

describe("which candles a window returns (like Binance)", () => {
  const row = (t: number): KlineRow => [t, "1", "1", "1", "1", "0"];
  const rows = [1, 2, 3, 4, 5, 6].map(row);
  it("from a start: the first ones; up to an end, or neither: the last ones", () => {
    expect(pickWindow(rows, { limit: 2, from: 2 }).map((r) => r[0])).toEqual([2, 3]);
    expect(pickWindow(rows, { limit: 2, to: 5 }).map((r) => r[0])).toEqual([4, 5]);
    expect(pickWindow(rows, { limit: 2 }).map((r) => r[0])).toEqual([5, 6]);
  });
  it("hands an older window than Kraken keeps to Yahoo", () => {
    const bar = 300_000;
    const oldest = 1_000 * bar; // Kraken's first candle
    expect(krakenCovers(oldest, { limit: 100 }, bar)).toBe(true);
    expect(krakenCovers(oldest, { limit: 100, from: oldest + 5 * bar }, bar)).toBe(true);
    expect(krakenCovers(oldest, { limit: 100, from: oldest - 50 * bar }, bar)).toBe(false);
    // Only an end: the window starts `limit` candles before it.
    expect(krakenCovers(oldest, { limit: 1000, to: oldest + 10 * bar }, bar)).toBe(false);
    expect(krakenCovers(undefined, { limit: 10 }, bar)).toBe(false);
  });
});
