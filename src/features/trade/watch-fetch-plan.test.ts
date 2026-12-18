import { describe, expect, it } from "vitest";
import { planWatchFetches, tooBigToWatch, WATCH_ITEM_LIMIT, watchTier } from "./watch-fetch-plan";

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 18, 12, 0);

describe("the minute watcher's fetch plan", () => {
  it("fetches each market once for accounts with the same candle size", () => {
    const { fetches, uses } = planWatchFetches(
      [
        [{ symbol: "BTCUSDT", from: NOW - 30 * MIN }],
        [{ symbol: "BTCUSDT", from: NOW - 10 * MIN }],
      ],
      NOW,
    );
    expect([...fetches.values()]).toEqual([
      { symbol: "BTCUSDT", tier: watchTier(NOW - 30 * MIN, NOW), from: NOW - 30 * MIN },
    ]);
    expect(uses[0].get("BTCUSDT")).toBe(uses[1].get("BTCUSDT"));
  });

  it("never fetches a market Jaguar doesn't know (saved data is untrusted)", () => {
    const junk = Array.from({ length: 500 }, (_, i) => ({
      symbol: `FAKE${i}USDT`,
      from: NOW - MIN,
    }));
    const { fetches, uses } = planWatchFetches(
      [[...junk, { symbol: "ETHUSDT", from: NOW - MIN }]],
      NOW,
    );
    expect([...fetches.values()].map((f) => f.symbol)).toEqual(["ETHUSDT"]);
    expect(uses[0].has("FAKE1USDT")).toBe(false);
  });

  it("one account's very old trade can't coarsen everyone else's candles", () => {
    const { fetches, uses } = planWatchFetches(
      [
        [{ symbol: "BTCUSDT", from: 0 }], // edited to 1970
        [{ symbol: "BTCUSDT", from: NOW - 5 * MIN }],
      ],
      NOW,
    );
    expect(fetches.get(uses[0].get("BTCUSDT")!)!.tier.interval).toBe("1h");
    const honest = fetches.get(uses[1].get("BTCUSDT")!)!;
    expect(honest.tier.interval).toBe("1m");
    expect(honest.from).toBe(NOW - 5 * MIN);
  });

  it("an account's markets share one candle size so its checks line up", () => {
    const { fetches, uses } = planWatchFetches(
      [
        [
          { symbol: "GBP_JPY", from: NOW - 3 * 1440 * MIN },
          { symbol: "USD_JPY", from: NOW - 10 * MIN },
        ],
      ],
      NOW,
    );
    const sizes = [...uses[0].values()].map((k) => fetches.get(k)!.tier.interval);
    expect(sizes).toEqual(["15m", "15m"]);
  });

  it("skips impossible moments (not a number, or in the future)", () => {
    const { fetches } = planWatchFetches(
      [[{ symbol: "BTCUSDT", from: Number.NaN }], [{ symbol: "ETHUSDT", from: NOW + 60 * MIN }]],
      NOW,
    );
    expect(fetches.size).toBe(0);
  });

  it("picks candle sizes by gap", () => {
    expect(watchTier(NOW - 16 * 60 * MIN, NOW).interval).toBe("1m");
    expect(watchTier(NOW - 17 * 60 * MIN, NOW).interval).toBe("15m");
    expect(watchTier(NOW - 11 * 1440 * MIN, NOW).interval).toBe("1h");
  });
});

describe("accounts too big to watch", () => {
  it("skips an account edited to hold thousands of trades, never a real one", () => {
    const many = (n: number) => Array.from({ length: n }, () => ({}));
    expect(tooBigToWatch({ positions: many(20), pending: many(10) })).toBe(false);
    expect(tooBigToWatch({ positions: many(WATCH_ITEM_LIMIT + 1), pending: [] })).toBe(true);
    expect(tooBigToWatch({ positions: "junk" })).toBe(false);
  });
});
