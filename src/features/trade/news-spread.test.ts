import { afterEach, describe, expect, it } from "vitest";
import {
  atRollover,
  NEWS_AFTER_MS,
  NEWS_BEFORE_MS,
  NEWS_SPREAD_CROSS,
  NEWS_SPREAD_CRYPTO,
  NEWS_SPREAD_MAJOR,
  newsFactor,
  ROLLOVER_SPREAD,
  setSpreadNews,
  spreadWidening,
  type SpreadEvent,
} from "./news-spread";
import { brokerQuote, normalSpread, spreadFor } from "./paper-account";
import { missedEvents } from "./catch-up";

const MIN = 60_000;
/** Wednesday 9 Dec 2026, 13:30 UTC = 8:30 New York: a US CPI release. */
const CPI_AT = Date.UTC(2026, 11, 9, 13, 30);
const cpi: SpreadEvent = { title: "CPI m/m", currency: "USD", impact: "high", at: CPI_AT };
const euroTalk: SpreadEvent = {
  title: "ECB speaks",
  currency: "EUR",
  impact: "medium",
  at: CPI_AT,
};

afterEach(() => setSpreadNews([]));

describe("spreadWidening (like a real broker)", () => {
  it("widens from 2 minutes before to 3 minutes after a big report", () => {
    expect(spreadWidening("EUR_USD", CPI_AT - NEWS_BEFORE_MS - 1, [cpi]).factor).toBe(1);
    expect(spreadWidening("EUR_USD", CPI_AT - NEWS_BEFORE_MS, [cpi]).factor).toBe(
      NEWS_SPREAD_MAJOR,
    );
    expect(spreadWidening("EUR_USD", CPI_AT + NEWS_AFTER_MS - 1, [cpi]).factor).toBe(
      NEWS_SPREAD_MAJOR,
    );
    expect(spreadWidening("EUR_USD", CPI_AT + NEWS_AFTER_MS, [cpi]).factor).toBe(1);
  });

  it("more on crosses and gold, a little on crypto, nothing on markets the news doesn't touch", () => {
    expect(newsFactor("EUR_USD")).toBe(NEWS_SPREAD_MAJOR);
    expect(newsFactor("EUR_GBP")).toBe(NEWS_SPREAD_CROSS);
    expect(newsFactor("XAU_USD")).toBe(NEWS_SPREAD_CROSS);
    expect(newsFactor("BTCUSDT")).toBe(NEWS_SPREAD_CRYPTO);
    expect(spreadWidening("BTCUSDT", CPI_AT, [cpi]).factor).toBe(NEWS_SPREAD_CRYPTO);
    // US news doesn't move EUR/GBP.
    expect(spreadWidening("EUR_GBP", CPI_AT, [cpi]).factor).toBe(1);
  });

  it("only high-impact reports widen it", () => {
    expect(spreadWidening("EUR_USD", CPI_AT, [euroTalk]).factor).toBe(1);
  });

  it("widens forex at the 5pm New York rollover, in winter and summer", () => {
    const winter = Date.UTC(2026, 11, 9, 22, 0); // 17:00 New York (UTC-5)
    const summer = Date.UTC(2026, 6, 8, 21, 0); // 17:00 New York (UTC-4)
    expect(atRollover("EUR_USD", winter)).toBe(true);
    expect(atRollover("EUR_USD", summer)).toBe(true);
    expect(atRollover("EUR_USD", winter - 3 * MIN)).toBe(false);
    expect(atRollover("EUR_USD", winter + 5 * MIN)).toBe(false);
    expect(atRollover("BTCUSDT", winter)).toBe(false); // crypto has no rollover spread
    expect(spreadWidening("EUR_USD", winter, [])).toEqual({
      factor: ROLLOVER_SPREAD,
      why: "rollover",
    });
  });
});

describe("the spread every price uses", () => {
  it("follows the calendar it's given, at the moment priced", () => {
    setSpreadNews([cpi]);
    const normal = normalSpread(1.1, "EUR_USD");
    expect(spreadFor(1.1, "EUR_USD", CPI_AT)).toBeCloseTo(normal * NEWS_SPREAD_MAJOR, 12);
    expect(spreadFor(1.1, "EUR_USD", CPI_AT - 60 * MIN)).toBeCloseTo(normal, 12);
    const q = brokerQuote(1.1, "EUR_USD", CPI_AT);
    expect(q.ask - q.bid).toBeCloseTo(normal * NEWS_SPREAD_MAJOR, 12);
  });

  it("a replay (catch-up, the server) charges the news spread only on the news candle", () => {
    setSpreadNews([cpi]);
    const buy = { id: "b", side: "buy" as const, stopLoss: 1.0998, takeProfit: 1.2, from: 0 };
    // The low comes 1.5 pips above the stop. Normal spread (1 pip): the bid stays above it.
    // News spread (5 pips): the bid dips 2.5 pips under the low, through the stop.
    const candle = (time: number) => ({
      time,
      open: 1.1005,
      high: 1.1006,
      low: 1.09995,
      close: 1.1004,
    });
    const quote = (mid: number, at: number) => brokerQuote(mid, "EUR_USD", at);
    expect(missedEvents([candle(CPI_AT - 60 * MIN)], MIN, [], [buy], quote)).toEqual([]);
    const ev = missedEvents([candle(CPI_AT)], MIN, [], [buy], quote);
    expect(ev).toMatchObject([{ kind: "exit", reason: "stop-loss", at: CPI_AT }]);
  });
});
