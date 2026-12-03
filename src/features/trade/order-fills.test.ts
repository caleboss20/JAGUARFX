/**
 * The order maths, checked against numbers worked out by hand:
 * market / limit / stop entries, stop loss, take profit, P&L, equity,
 * margin and sizing. Quotes are bid / ask (buys fill at the ask, sells at the bid).
 */
import { describe, expect, it } from "vitest";
import { computeTicket, exitFill, pendingFill, positionPnl } from "./order-math";
import { brokerQuote, CRYPTO_SPREAD_PCT, exitPrice } from "./paper-account";

const q = (bid: number, ask: number) => ({ bid, ask });

describe("buy limit (wait for the price to DROP to my price)", () => {
  const o = { side: "buy" as const, type: "limit" as const, price: 100 };
  it("waits while the ask is above my price", () => {
    expect(pendingFill(o, q(100.5, 101))).toBeNull();
  });
  it("fills at my price when the ask reaches it", () => {
    expect(pendingFill(o, q(99.5, 100))).toBe(100);
  });
  it("fills at the better price if the market drops past it", () => {
    expect(pendingFill(o, q(97.5, 98))).toBe(98);
  });
  it("placed above the market by mistake: fills at the market, never worse", () => {
    expect(pendingFill({ ...o, price: 105 }, q(99.5, 100))).toBe(100);
  });
});

describe("sell limit (wait for the price to RISE to my price)", () => {
  const o = { side: "sell" as const, type: "limit" as const, price: 110 };
  it("waits while the bid is below my price", () => {
    expect(pendingFill(o, q(109, 109.5))).toBeNull();
  });
  it("fills at my price when the bid reaches it", () => {
    expect(pendingFill(o, q(110, 110.5))).toBe(110);
  });
  it("fills at the better price if the market jumps past it", () => {
    expect(pendingFill(o, q(112, 112.5))).toBe(112);
  });
});

describe("buy stop (breakout: wait for the price to RISE to my price)", () => {
  const o = { side: "buy" as const, type: "stop" as const, price: 120 };
  it("waits while the ask is below my price", () => {
    expect(pendingFill(o, q(118.5, 119))).toBeNull();
  });
  it("fills at the ask when triggered", () => {
    expect(pendingFill(o, q(119.5, 120))).toBe(120);
  });
  it("slips to the market price if the price jumps past it", () => {
    expect(pendingFill(o, q(124.5, 125))).toBe(125);
  });
});

describe("sell stop (breakdown: wait for the price to DROP to my price)", () => {
  const o = { side: "sell" as const, type: "stop" as const, price: 90 };
  it("waits while the bid is above my price", () => {
    expect(pendingFill(o, q(91, 91.5))).toBeNull();
  });
  it("fills at the bid when triggered", () => {
    expect(pendingFill(o, q(90, 90.5))).toBe(90);
  });
  it("slips to the market price if the price gaps below it", () => {
    expect(pendingFill(o, q(85, 85.5))).toBe(85);
  });
});

describe("stop loss and take profit", () => {
  const long = { side: "buy" as const, stopLoss: 95, takeProfit: 110 };
  const short = { side: "sell" as const, stopLoss: 105, takeProfit: 90 };
  it("long: nothing happens between the stop and the target", () => {
    expect(exitFill(long, q(100, 100.5))).toBeNull();
  });
  it("long: stop hit when the BID falls to it, closes at the stop", () => {
    expect(exitFill(long, q(95, 95.5))).toEqual({ price: 95, reason: "stop-loss" });
  });
  it("long: a gap below the stop closes at the real (worse) price", () => {
    expect(exitFill(long, q(92, 92.5))).toEqual({ price: 92, reason: "stop-loss" });
  });
  it("long: target hit when the BID rises to it, closes at the target", () => {
    expect(exitFill(long, q(110, 110.5))).toEqual({ price: 110, reason: "take-profit" });
    expect(exitFill(long, q(115, 115.5))).toEqual({ price: 110, reason: "take-profit" });
  });
  it("long: the ask touching the target is not enough (you sell at the bid)", () => {
    expect(exitFill(long, q(109.5, 110))).toBeNull();
  });
  it("short: stop hit when the ASK rises to it", () => {
    expect(exitFill(short, q(104.5, 105))).toEqual({ price: 105, reason: "stop-loss" });
    expect(exitFill(short, q(107.5, 108))).toEqual({ price: 108, reason: "stop-loss" });
  });
  it("short: target hit when the ASK falls to it", () => {
    expect(exitFill(short, q(89.5, 90))).toEqual({ price: 90, reason: "take-profit" });
  });
  it("no target set: only the stop can close it", () => {
    expect(exitFill({ side: "buy", stopLoss: 95 }, q(500, 500.5))).toBeNull();
  });
});

describe("P&L", () => {
  it("long makes money when the price rises", () => {
    expect(positionPnl({ side: "buy", entry: 100, size: 2 }, 110)).toBe(20);
    expect(positionPnl({ side: "buy", entry: 100, size: 2 }, 95)).toBe(-10);
  });
  it("short makes money when the price falls", () => {
    expect(positionPnl({ side: "sell", entry: 100, size: 2 }, 90)).toBe(20);
    expect(positionPnl({ side: "sell", entry: 100, size: 2 }, 105)).toBe(-10);
  });
  it("a round trip at the same mid costs exactly one spread", () => {
    const mid = 60_000;
    const { ask } = brokerQuote(mid);
    const pnl = positionPnl({ side: "buy", entry: ask, size: 1 }, exitPrice("buy", mid));
    expect(pnl).toBeCloseTo(-mid * CRYPTO_SPREAD_PCT, 6);
  });
});

describe("a real trade from the Trade screen (BTC long, $10,000 account)", () => {
  // Long 0.03039 BTC at 51,823.06, stop 50,178.76, target 57,347.92, mid 52,106.85.
  const pos = { side: "buy" as const, entry: 51_823.06, size: 0.03039 };
  const mid = 52_106.85;
  it("open P&L is valued at the bid (what you'd sell at): +$8.39", () => {
    expect(positionPnl(pos, exitPrice("buy", mid))).toBeCloseTo(8.39, 2);
  });
  it("equity = balance + open P&L: $10,005.19", () => {
    const equity = 9_996.8 + positionPnl(pos, exitPrice("buy", mid));
    expect(equity).toBeCloseTo(10_005.19, 2);
  });
  it("the stop loses about 0.5% of the account ($50)", () => {
    expect(-positionPnl(pos, 50_178.76)).toBeCloseTo(49.97, 2);
  });
  it("the spread is 15.63 at this price", () => {
    const { bid, ask } = brokerQuote(mid);
    expect(ask - bid).toBeCloseTo(15.63, 2);
  });
});

describe("sizing a pending order", () => {
  const ticket = (side: "buy" | "sell", type: "limit" | "stop", entry: number, stop: number) =>
    computeTicket({
      side,
      type,
      entry,
      stopLoss: stop,
      takeProfit: undefined,
      riskPercent: 1,
      balance: 10_000,
      marketPrice: 60_000,
      leverage: 10,
      freeMargin: 10_000,
    });
  it("buy limit: $100 risk with a $1,000 stop = 0.1 BTC, margin $590 at 10:1", () => {
    const t = ticket("buy", "limit", 59_000, 58_000);
    expect(t.size).toBe(0.1);
    expect(t.lossAtStop).toBeCloseTo(100, 6);
    expect(t.margin).toBeCloseTo(590, 6);
  });
  it("sell stop below the market sizes the same way", () => {
    const t = ticket("sell", "stop", 59_000, 60_000);
    expect(t.size).toBe(0.1);
    expect(t.lossAtStop).toBeCloseTo(100, 6);
  });
  it("warns when a limit or stop is on the wrong side of the market", () => {
    const warn = (t: ReturnType<typeof ticket>) =>
      t.issues.some((i) => i.level === "warning" && i.field === "entryPrice");
    expect(warn(ticket("buy", "limit", 61_000, 60_500))).toBe(true); // buy limit above
    expect(warn(ticket("buy", "stop", 59_000, 58_500))).toBe(true); // buy stop below
    expect(warn(ticket("sell", "limit", 59_000, 59_500))).toBe(true); // sell limit below
    expect(warn(ticket("sell", "stop", 61_000, 61_500))).toBe(true); // sell stop above
    expect(warn(ticket("buy", "limit", 59_000, 58_500))).toBe(false);
    expect(warn(ticket("sell", "stop", 59_000, 59_500))).toBe(false);
  });
});
