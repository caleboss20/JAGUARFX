/** The server watcher closes trades exactly like the app does. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  catchUpMissed,
  getPaperState,
  placeOrder,
  resetAccount,
  type PaperState,
  type Position,
} from "./paper-engine";
import type { MidCandle } from "./catch-up";
import { watchAccount, watchMarket } from "./server-watch";

const MIN = 60_000;
afterEach(() => vi.useRealTimers());

function candlesFrom(opened: number, back: number, drop: number): MidCandle[] {
  const out: MidCandle[] = [];
  for (let t = Math.ceil(opened / (15 * MIN)) * 15 * MIN; t < back; t += 15 * MIN)
    out.push(
      t < drop
        ? { time: t, open: 48_000, high: 48_300, low: 47_600, close: 48_000 }
        : { time: t, open: 47_900, high: 47_950, low: 43_500, close: 44_000 },
    );
  return out;
}

describe("the minute watcher", () => {
  it("closes a stop at the stop, the same as the app's catch-up", async () => {
    vi.useFakeTimers();
    const opened = new Date(2026, 11, 4, 20, 44).getTime();
    vi.setSystemTime(opened);
    resetAccount(10_000);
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
    });
    const before: PaperState = JSON.parse(JSON.stringify(getPaperState()));
    const back = opened + 11 * 60 * MIN;
    const drop = new Date(2026, 11, 4, 23, 0).getTime();
    const candles = candlesFrom(opened, back, drop);

    // Server.
    const server = watchMarket(before, "BTCUSDT", candles, 15 * MIN, 0);
    expect(server.closed).toHaveLength(1);
    expect(server.closed[0].closedWhileAway).toBe(true);

    // App.
    vi.setSystemTime(back);
    await catchUpMissed(async () => ({ candles, barMs: 15 * MIN }));
    const app = getPaperState();

    expect(server.state.positions).toHaveLength(0);
    expect(server.state.balance).toBeCloseTo(app.balance, 9);
    const [s, a] = [server.state.closed[0], app.closed[0]];
    expect(s.exit).toBe(a.exit);
    expect(s.closedAt).toBe(a.closedAt);
    expect(s.pnl).toBeCloseTo(a.pnl, 9);
  });

  it("fills a pending order, then closes it at its target", () => {
    const t0 = new Date(2026, 11, 5, 1, 0).getTime();
    const s: PaperState = {
      startingBalance: 10_000,
      balance: 10_000,
      positions: [],
      closed: [],
      pending: [
        {
          id: "o1",
          symbol: "BTCUSDT",
          side: "buy",
          type: "limit",
          price: 47_000,
          size: 0.01,
          stopLoss: 46_000,
          takeProfit: 49_000,
          createdAt: t0,
        },
      ],
    };
    const c = (i: number, low: number, high: number): MidCandle => ({
      time: t0 + i * MIN,
      open: (low + high) / 2,
      high,
      low,
      close: (low + high) / 2,
    });
    const r = watchMarket(
      s,
      "BTCUSDT",
      [c(1, 47_500, 48_000), c(2, 46_900, 47_600), c(3, 47_800, 49_200)],
      MIN,
      0,
    );
    expect(r.filled).toEqual(["o1"]);
    expect(r.closed[0].reason).toBe("take-profit");
    expect(r.closed[0].exit).toBe(49_000);
    expect(r.state.pending).toHaveLength(0);
  });

  it("checks nothing it already checked", () => {
    const s: PaperState = {
      startingBalance: 10_000,
      balance: 10_000,
      pending: [],
      closed: [],
      positions: [
        {
          id: "p",
          symbol: "BTCUSDT",
          side: "buy",
          size: 0.01,
          entry: 48_000,
          stopLoss: 47_000,
          openedAt: 0,
        },
      ],
    };
    const old: MidCandle = {
      time: 1000 * MIN,
      open: 46_000,
      high: 46_500,
      low: 45_000,
      close: 46_000,
    };
    expect(watchMarket(s, "BTCUSDT", [old], MIN, 2000 * MIN).closed).toHaveLength(0);
  });
});

describe("the minute watcher on a prop-firm challenge", () => {
  const T0 = Date.UTC(2026, 11, 7, 10, 0);
  const pos = (id: string, stopLoss: number): Position => ({
    id,
    symbol: "BTCUSDT",
    side: "buy",
    size: 1,
    entry: 40_000,
    stopLoss,
    openedAt: T0 - MIN,
  });
  const challenge = {
    preset: "ee-2-legacy",
    phase: 1,
    tryNo: 1,
    since: T0 - MIN,
    dayKey: "2026-12-07",
    dayBase: 10_000,
    high: 10_000,
    checkedAt: T0,
  };
  const bar = (i: number, low: number, close: number): MidCandle => ({
    time: T0 + i * MIN,
    open: close,
    high: Math.max(close, low),
    low,
    close,
  });

  it("fails the challenge at the minute equity touched the daily limit, and closes everything", () => {
    const s: PaperState = {
      startingBalance: 10_000,
      balance: 10_000,
      positions: [pos("a", 38_000)],
      pending: [],
      closed: [],
      challenge,
    };
    const candles = [bar(0, 39_900, 39_950), bar(1, 39_400, 39_800), bar(2, 39_900, 40_000)];
    const r = watchAccount(s, new Map([["BTCUSDT", { candles, barMs: MIN }]]), T0, T0 + 10 * MIN);
    expect(r.failed).toBe(true);
    expect(r.state.challenge?.failRule).toBe("daily");
    expect(r.state.challenge?.failedAt).toBe(T0 + MIN);
    expect(r.state.positions).toHaveLength(0);
    expect(r.state.closed[0].reason).toBe("rule-break");
    // Commission: $3 per lot, so 1 lot in and out costs $3.
    expect(r.state.closed[0].fees).toBeCloseTo(3);
  });

  it("a stop that closed the trade first means no fail", () => {
    const s: PaperState = {
      startingBalance: 10_000,
      balance: 10_000,
      positions: [pos("a", 39_700)],
      pending: [],
      closed: [],
      challenge,
    };
    const candles = [bar(0, 39_650, 39_700), bar(1, 39_000, 39_100)];
    const r = watchAccount(s, new Map([["BTCUSDT", { candles, barMs: MIN }]]), T0, T0 + 10 * MIN);
    expect(r.failed).toBe(false);
    expect(r.state.closed[0].reason).toBe("stop-loss");
    expect(r.state.challenge?.checkedAt).toBe(T0 + 2 * MIN);
  });
});

describe("take profit in parts while no tab is open", () => {
  it("the server and the app's catch-up bank the part and close the rest at entry, the same", async () => {
    vi.useFakeTimers();
    const opened = new Date(2026, 11, 6, 9, 0).getTime();
    vi.setSystemTime(opened);
    resetAccount(10_000);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 48_000,
      size: 0.1,
      stopLoss: 47_000,
      takeProfit: 51_000,
      leverage: 10,
      parts: [{ price: 49_000, share: 0.5 }],
      beAfterFirst: true,
    });
    const before: PaperState = JSON.parse(JSON.stringify(getPaperState()));
    const entry = before.positions[0].entry;
    const t0 = Math.ceil(opened / (15 * MIN)) * 15 * MIN;
    const candles: MidCandle[] = [
      { time: t0, open: 48_000, high: 49_200, low: 47_900, close: 49_100 }, // reaches 1R
      { time: t0 + 15 * MIN, open: 49_100, high: 49_150, low: 46_500, close: 46_600 }, // falls through entry
    ];
    const back = t0 + 60 * MIN;

    const server = watchMarket(before, "BTCUSDT", candles, 15 * MIN, 0);
    vi.setSystemTime(back);
    await catchUpMissed(async () => ({ candles, barMs: 15 * MIN }));
    const app = getPaperState();

    for (const s of [server.state, app]) {
      expect(s.positions).toHaveLength(0);
      const t = s.closed[0];
      expect(t.parts?.[0].done?.price).toBe(49_000);
      expect(t.reason).toBe("stop-loss");
      // Half at 49,000, half back at the entry: not a full loss at the original stop.
      expect(t.exit).toBeCloseTo((49_000 + entry) / 2, 6);
      expect(t.pnl).toBeGreaterThan(0);
    }
    expect(server.state.balance).toBeCloseTo(app.balance, 9);
    expect(server.state.closed[0].pnl).toBeCloseTo(app.closed[0].pnl, 9);
  });
});
