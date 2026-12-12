import { describe, expect, it } from "vitest";
import type { SpreadEvent } from "@/features/trade/news-spread";
import {
  marketsYouTrade,
  NEWS_ALERT_SOON_MS,
  newsAlertsDue,
  newsAlertWords,
  TRADED_RECENTLY_DAYS,
} from "./news-alerts";

const MIN = 60_000;
const AT = Date.UTC(2026, 11, 9, 13, 30);
const cpi: SpreadEvent = { title: "CPI m/m", currency: "USD", impact: "high", at: AT };

describe("marketsYouTrade", () => {
  it("open trades and orders, then markets traded this week, once each", () => {
    const now = AT;
    const old = now - (TRADED_RECENTLY_DAYS + 1) * 86_400_000;
    expect(
      marketsYouTrade(
        [{ symbol: "EUR_USD" }],
        [
          { symbol: "GBP_JPY", closedAt: now - 1000 },
          { symbol: "EUR_USD", closedAt: now - 1000 },
          { symbol: "USD_CAD", closedAt: old },
        ],
        now,
      ),
    ).toEqual(["EUR_USD", "GBP_JPY"]);
  });
});

describe("newsAlertsDue", () => {
  const none = new Set<string>();
  it("a heads-up 15 minutes before, then again when the spread widens", () => {
    expect(newsAlertsDue([cpi], AT - NEWS_ALERT_SOON_MS - MIN, ["EUR_USD"], none)).toEqual([]);
    const soon = newsAlertsDue([cpi], AT - NEWS_ALERT_SOON_MS, ["EUR_USD"], none);
    expect(soon.map((a) => a.stage)).toEqual(["soon"]);
    const wide = newsAlertsDue([cpi], AT - MIN, ["EUR_USD"], none);
    expect(wide.map((a) => a.stage)).toEqual(["wide"]);
    expect(newsAlertsDue([cpi], AT + 10 * MIN, ["EUR_USD"], none)).toEqual([]);
  });
  it("tells each moment once", () => {
    const [a] = newsAlertsDue([cpi], AT - 10 * MIN, ["EUR_USD"], none);
    expect(newsAlertsDue([cpi], AT - 9 * MIN, ["EUR_USD"], new Set([a.key]))).toEqual([]);
  });
  it("only for markets the report moves, and only big reports", () => {
    expect(newsAlertsDue([cpi], AT - 5 * MIN, ["EUR_GBP"], none)).toEqual([]);
    expect(newsAlertsDue([{ ...cpi, impact: "medium" }], AT - 5 * MIN, ["EUR_USD"], none)).toEqual(
      [],
    );
    const [a] = newsAlertsDue([cpi], AT - 5 * MIN, ["EUR_USD", "EUR_GBP", "BTCUSDT"], none);
    expect(a.symbols).toEqual(["EUR_USD", "BTCUSDT"]);
  });
});

describe("newsAlertWords: plain, and says not to trade", () => {
  it("before: what's coming, how much wider, and the advice", () => {
    const w = newsAlertWords(
      { stage: "soon", event: cpi, symbols: ["EUR_USD", "GBP_JPY"] },
      AT - 15 * MIN,
    );
    expect(w.title).toBe("Big news in 15 min: CPI m/m");
    expect(w.body).toContain("EUR/USD about 5×");
    expect(w.body).toContain("GBP/JPY about 8×");
    expect(w.body).toContain("Best not to open new trades");
  });
  it("during: wait it out, and a word about your open trade", () => {
    const w = newsAlertWords({ stage: "wide", event: cpi, symbols: ["EUR_USD"] }, AT, ["EUR_USD"]);
    expect(w.title).toBe("Spreads are wide now: CPI m/m");
    expect(w.body).toContain("Wait it out");
    expect(w.body).toContain("You have a trade or order open on EUR/USD");
  });
});
