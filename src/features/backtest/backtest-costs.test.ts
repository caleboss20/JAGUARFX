import { describe, expect, it } from "vitest";
import { presetById } from "@/features/challenge/rules";
import { NEWS_SPREAD_MAJOR, ROLLOVER_SPREAD } from "@/features/trade/news-spread";
import { normalSpread } from "@/features/trade/paper-account";
import {
  backtestSpread,
  closePrice,
  commissionFor,
  entryPrice,
  spreadWords,
} from "./backtest-costs";
import {
  closeTrade,
  exitOn,
  fillOn,
  stepBar,
  type BtOpen,
  type BtPending,
} from "./backtest-engine";

const PIP = 0.0001;
/** A quiet Tuesday, 10:00 UTC (seconds). */
const QUIET = Date.UTC(2026, 11, 8, 10) / 1000;
const bar = (low: number, high: number, time = QUIET + 3600) => ({
  time,
  open: (low + high) / 2,
  high,
  low,
  close: (low + high) / 2,
});

describe("the spread in a backtest", () => {
  it("normal on a quiet candle, wider at a past jobs report and at the rollover", () => {
    expect(backtestSpread("EUR_USD", 1.1, QUIET).spread).toBeCloseTo(
      normalSpread(1.1, "EUR_USD"),
      12,
    );
    // US jobs report, Friday 6 Nov 2026 at 8:30 New York (13:30 UTC).
    const nfp = Date.UTC(2026, 10, 6, 13, 30) / 1000;
    const atNews = backtestSpread("EUR_USD", 1.1, nfp);
    expect(atNews.widening.factor).toBe(NEWS_SPREAD_MAJOR);
    expect(atNews.spread).toBeCloseTo(normalSpread(1.1, "EUR_USD") * NEWS_SPREAD_MAJOR, 12);
    const rollover = Date.UTC(2026, 11, 8, 22, 0) / 1000; // 17:00 New York
    expect(backtestSpread("EUR_USD", 1.1, rollover).widening.factor).toBe(ROLLOVER_SPREAD);
  });

  it("says it the way traders do", () => {
    expect(spreadWords("EUR_USD", 1 * PIP)).toBe("1.0 pip");
    expect(spreadWords("EUR_USD", 5 * PIP)).toBe("5.0 pips");
  });
});

describe("bid and ask", () => {
  const half = 0.5 * PIP;
  it("a buy pays the ask and sells at the bid; a sell the other way round", () => {
    expect(entryPrice("buy", 1.1, half)).toBeCloseTo(1.10005, 10);
    expect(closePrice("buy", 1.1, half)).toBeCloseTo(1.09995, 10);
    expect(entryPrice("sell", 1.1, half)).toBeCloseTo(1.09995, 10);
    expect(closePrice("sell", 1.1, half)).toBeCloseTo(1.10005, 10);
  });

  const buy: BtOpen = {
    id: "b",
    side: "buy",
    entry: 1.1,
    stop: 1.099,
    target: 1.102,
    size: 100_000,
    risk: 100,
    openedAt: QUIET,
  };
  it("a buy's stop is hit when the bid touches it, even if the mid stays above", () => {
    // Low 0.4 pips above the stop: no hit on the mid, a hit on the bid (half spread 0.5 pips).
    const c = bar(1.09904, 1.1005);
    expect(exitOn(buy, c)).toBeUndefined();
    expect(exitOn(buy, c, half)).toEqual({ exit: 1.099, reason: "stop" });
  });

  it("a buy's target needs the bid to reach it", () => {
    const c = bar(1.1, 1.10204); // the mid reaches it, the bid doesn't
    expect(exitOn(buy, c)).toEqual({ exit: 1.102, reason: "target" });
    expect(exitOn(buy, c, half)).toBeUndefined();
  });

  it("a sell limit fills when the bid reaches its price", () => {
    const sell: BtPending = {
      id: "s",
      side: "sell",
      type: "limit",
      price: 1.102,
      stop: 1.104,
      size: 1,
      risk: 1,
      placedAt: QUIET,
    };
    const c = bar(1.1, 1.10204);
    expect(fillOn(sell, c)).toBe(1.102);
    expect(fillOn(sell, c, half)).toBeUndefined();
  });

  it("stepBar passes the spread to every check", () => {
    const r = stepBar("EUR_USD", [buy], bar(1.09904, 1.1005), [], half);
    expect(r.closed.map((t) => t.reason)).toEqual(["stop"]);
  });
});

describe("commission", () => {
  it("the firm's own, charged when the trade closes; none without a firm", () => {
    const ee = presetById("ee-1-legacy")!; // $3 a round lot
    expect(commissionFor(ee, "EUR_USD", 200_000, 1.1)).toBeCloseTo(6, 10);
    expect(commissionFor(undefined, "EUR_USD", 200_000, 1.1)).toBe(0);
    const t: BtOpen = {
      id: "t",
      side: "buy",
      entry: 1.1,
      stop: 1.099,
      size: 100_000,
      risk: 100,
      openedAt: QUIET,
      commission: 3,
    };
    // 10 pips on a standard lot = $100, less $3 commission.
    const done = closeTrade("EUR_USD", t, 1.101, QUIET + 60, "manual");
    expect(done.pnl).toBeCloseTo(97, 6);
    expect(done.r).toBeCloseTo(0.97, 6);
  });
});
