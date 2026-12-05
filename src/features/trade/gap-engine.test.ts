/**
 * After a gap (laptop asleep, tab closed), the first live price must not close
 * a trade at today's price: the missed candles are replayed first, so the stop
 * closes where and when price really touched it. (A real BTC trade: stop at
 * 47,073, touched at night, but closed next morning at 44,883.)
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  catchUpMissed,
  getPaperState,
  onPrice,
  repairLateExits,
  placeOrder,
  resetAccount,
  setCatchUpRunner,
} from "./paper-engine";
import type { MidCandle } from "./catch-up";

const MIN = 60_000;

afterEach(() => {
  vi.useRealTimers();
  setCatchUpRunner(null);
});

describe("prices missed while away", () => {
  it("waits for the missed candles, then closes at the stop, not at today's price", async () => {
    vi.useFakeTimers();
    const opened = new Date(2026, 11, 4, 20, 44).getTime();
    vi.setSystemTime(opened);
    resetAccount(10_000);
    const start = getPaperState().balance;
    expect(
      placeOrder({
        symbol: "BTCUSDT",
        displayName: "BTC/USD",
        side: "buy",
        type: "market",
        price: 48_189.92,
        size: 0.04521,
        stopLoss: 47_073.15,
        takeProfit: 51_674.52,
        leverage: 10,
      }),
    ).toBeNull();
    const entry = getPaperState().positions[0].entry;

    // Next morning: the first live price is far below the stop.
    const back = opened + 11 * 60 * MIN;
    vi.setSystemTime(back);
    const runner = vi.fn();
    setCatchUpRunner(runner);
    onPrice("BTCUSDT", 44_883);
    expect(getPaperState().positions).toHaveLength(1); // not closed at 44,883
    expect(runner).toHaveBeenCalled(); // asked for the missed candles

    // The candles: price falls through the stop at 23:00.
    const drop = new Date(2026, 11, 4, 23, 0).getTime();
    const candles: MidCandle[] = [];
    for (let t = Math.ceil(opened / (15 * MIN)) * 15 * MIN; t < back; t += 15 * MIN)
      candles.push(
        t < drop
          ? { time: t, open: 48_000, high: 48_300, low: 47_600, close: 48_000 }
          : t === drop
            ? { time: t, open: 47_900, high: 47_950, low: 43_500, close: 44_000 }
            : { time: t, open: 44_500, high: 45_200, low: 44_000, close: 44_800 },
      );
    await catchUpMissed(async () => ({ candles, barMs: 15 * MIN }));
    const s = getPaperState();
    expect(s.positions).toHaveLength(0);
    const t = s.closed[0];
    expect(t.reason).toBe("stop-loss");
    expect(t.exit).toBe(47_073.15);
    expect(t.closedAt).toBe(drop);
    // About 1R lost, not 3R.
    expect(t.pnl).toBeCloseTo((47_073.15 - entry) * 0.04521 - t.fees, 6);
    expect(s.balance - start).toBeCloseTo(t.pnl, 6);
  });

  it("uses live prices straight away when nothing was missed", () => {
    resetAccount(10_000);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 48_000,
      size: 0.01,
      stopLoss: 47_000,
      leverage: 10,
    });
    onPrice("BTCUSDT", 46_900);
    expect(getPaperState().positions).toHaveLength(0);
  });

  it("corrects a trade that already closed late, and the balance with it", async () => {
    vi.useFakeTimers();
    const opened = new Date(2026, 11, 4, 20, 44).getTime();
    vi.setSystemTime(opened);
    resetAccount(10_000);
    const start = getPaperState().balance;
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 48_189.92,
      size: 0.04521,
      stopLoss: 47_073.15,
      leverage: 10,
    });
    // Back after 11 hours with no candles: after 5 minutes, live prices take over (the old way).
    const back = opened + 11 * 60 * MIN;
    vi.setSystemTime(back);
    onPrice("BTCUSDT", 44_883);
    vi.setSystemTime(back + 6 * MIN);
    onPrice("BTCUSDT", 44_883);
    const late = getPaperState().closed[0];
    expect(late.exit).toBeLessThan(45_000);

    const drop = new Date(2026, 11, 4, 23, 0).getTime();
    const candles: MidCandle[] = [];
    for (let t = Math.ceil(opened / (15 * MIN)) * 15 * MIN; t < back; t += 15 * MIN)
      candles.push(
        t < drop
          ? { time: t, open: 48_000, high: 48_300, low: 47_600, close: 48_000 }
          : { time: t, open: 47_900, high: 47_950, low: 43_500, close: 44_000 },
      );
    expect(await repairLateExits(async () => ({ candles, barMs: 15 * MIN }))).toBe(1);
    const s = getPaperState();
    const t = s.closed[0];
    expect(t.exit).toBe(47_073.15);
    expect(t.closedAt).toBe(drop);
    expect(t.pnl).toBeGreaterThan(late.pnl);
    expect(s.balance - start).toBeCloseTo(t.pnl, 6);
    // Checked once only.
    expect(await repairLateExits(async () => ({ candles, barMs: 15 * MIN }))).toBe(0);
  });
});
