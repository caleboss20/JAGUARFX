/** Cross pairs in the paper engine: priced in dollars through the helper rate, never guessed. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLiveRates } from "@/features/market/symbols";
import type { MidCandle } from "./catch-up";
import {
  catchUpMissed,
  getPaperState,
  onPrice,
  placeOrder,
  resetAccount,
  type PaperState,
} from "./paper-engine";
import { watchAccount } from "./server-watch";

const MIN = 60_000;
afterEach(() => {
  setLiveRates(() => undefined);
  vi.useRealTimers();
});

const order = {
  symbol: "GBP_JPY",
  displayName: "GBP/JPY",
  side: "buy" as const,
  type: "market" as const,
  price: 190,
  size: 10_000,
  stopLoss: 189,
  takeProfit: 192,
  leverage: 50,
};

// First: the tests below send live prices at the real time, which marks those minutes as watched.
describe("GBP/JPY while nobody watched", () => {
  it("the server and the app close it alike, at USD/JPY of that minute", async () => {
    vi.useFakeTimers();
    // Tuesday 8 Dec 2026, London morning: forex is open.
    const opened = new Date(2026, 11, 8, 9, 0).getTime();
    vi.setSystemTime(opened);
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    resetAccount(10_000);
    expect(placeOrder(order)).toBeNull();
    const before: PaperState = JSON.parse(JSON.stringify(getPaperState()));
    const entry = before.positions[0].entry;

    // GBP/JPY falls through the stop at 10:00; USD/JPY was 140 by then.
    const drop = opened + 60 * MIN;
    const back = opened + 3 * 60 * MIN;
    const gbpjpy: MidCandle[] = [];
    const usdjpy: MidCandle[] = [];
    for (let t = opened + MIN; t < back; t += 15 * MIN) {
      const fell = t >= drop;
      gbpjpy.push(
        fell
          ? { time: t, open: 189.6, high: 189.7, low: 188.4, close: 188.5 }
          : { time: t, open: 190, high: 190.2, low: 189.8, close: 190 },
      );
      const r = fell ? 140 : 150;
      usdjpy.push({ time: t, open: r, high: r, low: r, close: r });
    }
    const prices = new Map([
      ["GBP_JPY", { candles: gbpjpy, barMs: 15 * MIN }],
      ["USD_JPY", { candles: usdjpy, barMs: 15 * MIN }],
    ]);

    // Server.
    const server = watchAccount(before, prices, opened, back);
    expect(server.closed).toHaveLength(1);

    // App: today's live USD/JPY is 160, but the stop must use 140 (its own minute).
    vi.setSystemTime(back);
    setLiveRates((s) => (s === "USD_JPY" ? 160 : undefined));
    await catchUpMissed(async (symbol) => ({
      candles: symbol === "USD_JPY" ? usdjpy : gbpjpy,
      barMs: 15 * MIN,
    }));
    const app = getPaperState();

    expect(app.positions).toHaveLength(0);
    const [s, a] = [server.closed[0], app.closed[0]];
    expect(a.reason).toBe("stop-loss");
    expect(s.exit).toBe(a.exit);
    expect(s.pnl).toBeCloseTo(a.pnl, 9);
    expect(server.state.balance).toBeCloseTo(app.balance, 9);
    // Both keep 1R in dollars at that minute's rate: 1 yen x 10,000 at 140.
    expect(s.riskUsd).toBeCloseTo(a.riskUsd!, 9);
    expect(a.riskUsd).toBeCloseTo(10_000 / 140, 6);
    // The loss is in yen at the stop, turned into dollars at 140.
    const yen = (a.exit - entry) * order.size;
    expect(a.pnl).toBeLessThan(yen / 140 + 1e-9);
    expect(a.pnl).toBeGreaterThan(yen / 140 - 5);
  });

  it("the server waits for USD/JPY's candles rather than guess", () => {
    vi.useFakeTimers();
    const opened = new Date(2026, 11, 8, 9, 0).getTime();
    vi.setSystemTime(opened);
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    resetAccount(10_000);
    expect(placeOrder(order)).toBeNull();
    const before: PaperState = JSON.parse(JSON.stringify(getPaperState()));
    const fell = [{ time: opened + MIN, open: 189, high: 189, low: 188, close: 188.5 }];
    const r = watchAccount(
      before,
      new Map([["GBP_JPY", { candles: fell, barMs: MIN }]]),
      opened,
      opened + 5 * MIN,
    );
    expect(r.closed).toHaveLength(0);
    expect(r.upTo).toBe(-Infinity); // nothing marked as checked
    expect(r.state.positions).toHaveLength(1);
  });
});

describe("GBP/JPY in the paper engine", () => {
  it("refuses the order while USD/JPY is unknown", () => {
    resetAccount(10_000);
    const err = placeOrder(order);
    expect(err).toMatch(/USD\/JPY/);
    expect(getPaperState().positions).toHaveLength(0);
  });

  it("opens with the rate, and the target pays yen turned into dollars", () => {
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    resetAccount(10_000);
    const start = getPaperState().balance;
    expect(placeOrder(order)).toBeNull();
    onPrice("GBP_JPY", 192.2); // the bid reaches the target
    const s = getPaperState();
    expect(s.positions).toHaveLength(0);
    const t = s.closed[0];
    expect(t.reason).toBe("take-profit");
    // About 2 yen x 10,000 = 20,000 yen = $133 at 150, less the spread paid at entry.
    expect(t.pnl).toBeGreaterThan(110);
    expect(t.pnl).toBeLessThan(134);
    expect(Number.isFinite(s.balance)).toBe(true);
    expect(s.balance - start).toBeCloseTo(t.pnl, 6);
    // 1R kept in dollars for the journal: 1 yen x 10,000 at 150 = $66.67.
    expect(t.riskUsd).toBeCloseTo(66.67, 1);
  });

  it("a stop reached while the rate is missing waits, and never breaks the balance", () => {
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    resetAccount(10_000);
    expect(placeOrder(order)).toBeNull();
    setLiveRates(() => undefined);
    onPrice("GBP_JPY", 188.5);
    let s = getPaperState();
    expect(s.positions).toHaveLength(1);
    expect(Number.isFinite(s.balance)).toBe(true);
    // The rate is back: the next price closes it at the stop's dollar value.
    setLiveRates((sym) => (sym === "USD_JPY" ? 150 : undefined));
    onPrice("GBP_JPY", 188.5);
    s = getPaperState();
    expect(s.positions).toHaveLength(0);
    expect(s.closed[0].reason).toBe("stop-loss");
    expect(Number.isFinite(s.closed[0].pnl)).toBe(true);
  });
});

describe("an open cross pair before its rate arrives", () => {
  it("new orders wait, stops can't be changed, equity stays a number", async () => {
    const { openPnlNow, positionMargin, updatePosition } = await import("./paper-engine");
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    resetAccount(10_000);
    expect(placeOrder(order)).toBeNull();
    setLiveRates(() => undefined); // e.g. a new device, before the first price
    const s = getPaperState();
    expect(Number.isFinite(positionMargin(s))).toBe(true);
    expect(Number.isFinite(openPnlNow(s))).toBe(true);
    const btc = {
      ...order,
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      price: 50_000,
      size: 0.01,
      stopLoss: 49_000,
      takeProfit: 52_000,
      leverage: 10,
    };
    expect(placeOrder(btc)).toMatch(/USD\/JPY/);
    expect(updatePosition(s.positions[0].id, { stopLoss: 188 }, 190)).toMatch(/USD\/JPY/);
  });
});
