/**
 * A slow connection must never fake a result. A founder's real case: the
 * connection hung, late prices kept the chart and P&L moving, the trade
 * "cashed out" at its target, but the market had really hit the stop first.
 * Now late prices are ignored, and when the connection is back the real
 * candles decide.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  feedMessage,
  feedConnected,
  gapFrom,
  markGap,
  resetFeeds,
  sourceSlowNow,
  updateFeeds,
} from "@/features/market/feed-health";
import { catchUpMissed, getPaperState, onPrice, placeOrder, resetAccount } from "./paper-engine";
import type { MidCandle } from "./catch-up";

const T0 = new Date(2026, 11, 5, 14, 0, 0).getTime();
const symbolsOf = () => ["BTCUSDT"];

beforeEach(() => {
  resetFeeds();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  resetFeeds();
});

describe("feed health", () => {
  it("learns this computer's normal delay, then spots late trades", () => {
    feedConnected("binance", true);
    // Normal: trades arrive 200 ms after they happen (and this clock is 5 s fast).
    feedMessage("binance", T0, T0 - 5_200);
    feedMessage("binance", T0 + 1000, T0 + 1000 - 5_200);
    expect(sourceSlowNow("binance", T0 + 1000)).toBe(false);
    // One late burst (a trade 8 s late, then on time again) is not a slow connection.
    feedMessage("binance", T0 + 2000, T0 + 2000 - 13_200);
    expect(sourceSlowNow("binance", T0 + 2000)).toBe(false);
    feedMessage("binance", T0 + 2500, T0 + 2500 - 5_200);
    expect(sourceSlowNow("binance", T0 + 6000)).toBe(false);
    // The connection really lags: every trade arrives 8 s late, for more than 3 s.
    for (let t = T0 + 7000; t <= T0 + 11_000; t += 1000) feedMessage("binance", t, t - 13_200);
    expect(sourceSlowNow("binance", T0 + 11_000)).toBe(true);
  });

  it("silence for more than a few seconds is slow", () => {
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    expect(sourceSlowNow("binance", T0 + 4_000)).toBe(false); // a burst pause: fine
    expect(sourceSlowNow("binance", T0 + 7_000)).toBe(true);
  });

  it("when it's healthy again, the slow time becomes a gap to replay", () => {
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    updateFeeds(T0, symbolsOf);
    updateFeeds(T0 + 10_000, symbolsOf); // hung
    expect(gapFrom("BTCUSDT")).toBeUndefined();
    feedMessage("binance", T0 + 20_000, T0 + 20_000);
    updateFeeds(T0 + 20_000, symbolsOf); // back
    expect(gapFrom("BTCUSDT")).toBe(T0);
  });
});

describe("a slow connection never fakes a result", () => {
  const order = () =>
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 90_000,
      size: 0.1,
      stopLoss: 89_000,
      takeProfit: 92_000,
      leverage: 10,
    });

  it("a late price past the target doesn't cash out", () => {
    resetAccount(10_000);
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    expect(order()).toBeNull();
    // 10 s of silence, then a burst of late trades that reach the target.
    vi.setSystemTime(T0 + 10_000);
    onPrice("BTCUSDT", 92_500);
    expect(getPaperState().positions).toHaveLength(1);
    expect(getPaperState().closed).toHaveLength(0);
  });

  it("back online: the real candles decide, and the stop came first", async () => {
    resetAccount(10_000);
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    expect(order()).toBeNull();
    // The connection hung from T0 + 2 s; it's back 60 s later.
    markGap("BTCUSDT", T0 + 2_000);
    const back = T0 + 62_000;
    vi.setSystemTime(back);
    feedMessage("binance", back, back);
    onPrice("BTCUSDT", 92_500); // first live price: above the target
    expect(getPaperState().positions).toHaveLength(1); // waits for the replay
    // Second by second: down through the stop at +20 s, up to the target at +50 s.
    const candles: MidCandle[] = [];
    for (let t = T0 + 2_000; t < back; t += 1000) {
      const p = t < T0 + 20_000 ? 89_800 : t === T0 + 20_000 ? 88_900 : 91_000;
      candles.push({ time: t, open: p, high: t === T0 + 50_000 ? 92_100 : p, low: p, close: p });
    }
    const fine: boolean[] = [];
    await catchUpMissed(async (_s, _f, _t, f) => {
      fine.push(!!f);
      return { candles, barMs: 1000 };
    });
    expect(fine).toEqual([true]); // asked for the finest candles
    const s = getPaperState();
    expect(s.positions).toHaveLength(0);
    expect(s.closed[0].reason).toBe("stop-loss");
    expect(s.closed[0].closedAt).toBe(T0 + 20_000);
    expect(gapFrom("BTCUSDT")).toBeUndefined(); // live prices count again
  });

  it("no trading by hand at a late price", () => {
    resetAccount(10_000);
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    vi.setSystemTime(T0 + 10_000);
    expect(order()).toMatch(/connection is slow/);
  });
});

describe("just back online", () => {
  it("the first fresh price waits until the slow time is replayed", () => {
    resetAccount(10_000);
    feedConnected("binance", true);
    feedMessage("binance", T0, T0);
    updateFeeds(T0, symbolsOf);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 90_000,
      size: 0.1,
      stopLoss: 89_000,
      takeProfit: 92_000,
      leverage: 10,
    });
    updateFeeds(T0 + 10_000, symbolsOf); // hung: marked slow
    // Fresh (on-time) price arrives before the once-a-second check runs.
    vi.setSystemTime(T0 + 10_500);
    feedMessage("binance", T0 + 10_500, T0 + 10_500);
    onPrice("BTCUSDT", 92_500);
    expect(getPaperState().closed).toHaveLength(0);
  });
});
