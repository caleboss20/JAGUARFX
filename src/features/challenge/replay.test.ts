import { describe, expect, it } from "vitest";
import { findBreach, type ReplayCandle } from "./replay";
import { presetById } from "./rules";

const legacy2 = presetById("ee-2-legacy")!;
const legacy1 = presetById("ee-1-legacy")!;
const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 7, 10, 0); // a Monday morning, same firm day throughout

/** 1 BTC bought at 40,000: $1 a dollar of price. */
const buy = (openedAt = T0, closedAt?: number) => ({
  symbol: "BTCUSDT",
  side: "buy" as const,
  openedAt,
  closedAt,
  pnlAt: (mid: number) => mid - 40_000,
});
const bars = (lows: number[], closes = lows): ReplayCandle[] =>
  lows.map((low, i) => ({
    time: T0 + i * MIN,
    open: closes[i],
    high: Math.max(closes[i], low),
    low,
    close: closes[i],
  }));

const base = {
  preset: legacy2,
  startingBalance: 10_000,
  balance: 10_000,
  balanceSteps: [],
  barMs: MIN,
  from: T0,
  to: T0 + 60 * MIN,
  day: { dayKey: "2026-12-07", dayBase: 10_000, high: 10_000 },
};

describe("finding the moment a challenge broke while nobody watched", () => {
  it("a wick below the daily limit fails it, even if price came back", () => {
    const r = findBreach({
      ...base,
      trades: [buy()],
      candles: {
        BTCUSDT: bars([39_900, 39_600, 39_450, 39_900], [39_950, 39_700, 39_800, 40_000]),
      },
    });
    expect(r.breach?.rule).toBe("daily");
    expect(r.breach?.at).toBe(T0 + 2 * MIN);
    expect(r.breach?.floor).toBe(9_500);
    expect(r.breach?.prices.BTCUSDT).toBe(39_450);
  });

  it("no breach when the worst point stays above the limit", () => {
    const r = findBreach({
      ...base,
      trades: [buy()],
      candles: { BTCUSDT: bars([39_900, 39_600, 39_510]) },
    });
    expect(r.breach).toBeUndefined();
  });

  it("a trade closed earlier (by its stop) no longer counts", () => {
    const r = findBreach({
      ...base,
      trades: [buy(T0, T0 + MIN)],
      balanceSteps: [{ at: T0 + MIN, change: -300 }],
      candles: { BTCUSDT: bars([39_800, 39_700, 39_000]) },
    });
    expect(r.breach).toBeUndefined();
  });

  it("trailing max loss: the line rises with the best close", () => {
    const r = findBreach({
      ...base,
      preset: legacy1,
      trades: [buy()],
      // Up to +500 (high 10,500, line 9,900), then a dip to -150 breaks it.
      candles: { BTCUSDT: bars([40_000, 40_400, 39_850], [40_300, 40_500, 39_900]) },
    });
    expect(r.breach?.rule).toBe("max");
    expect(r.breach?.floor).toBe(9_900);
  });

  it("a new firm day starts from the higher of balance or equity", () => {
    const evening = Date.UTC(2026, 11, 7, 21, 58);
    const r = findBreach({
      ...base,
      from: evening,
      to: evening + 5 * MIN,
      trades: [buy(evening)],
      candles: {
        BTCUSDT: [0, 1, 2, 3].map((i) => ({
          time: evening + i * MIN,
          open: 40_300,
          high: 40_300,
          low: 40_300,
          close: 40_300,
        })),
      },
    });
    expect(r.breach).toBeUndefined();
    expect(r.day.dayKey).toBe("2026-12-08");
    expect(r.day.dayBase).toBe(10_300);
  });
});
