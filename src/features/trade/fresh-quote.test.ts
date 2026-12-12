import { describe, expect, it } from "vitest";
import { BOOK_FRESH_MS, freshMid, marketFill } from "./fresh-quote";
import { brokerQuote } from "./paper-account";

const NOW = 1_000_000;

describe("the freshest price", () => {
  it("uses the book while it's fresh, else the last trade", () => {
    const book = { bid: 99, ask: 101, at: NOW - 500 };
    expect(freshMid(book, 90, NOW)).toBe(100);
    expect(freshMid({ ...book, at: NOW - BOOK_FRESH_MS - 1 }, 90, NOW)).toBe(90);
    expect(freshMid(undefined, undefined, NOW)).toBeUndefined();
  });
});

describe("a market order fills at the price when you confirm", () => {
  it("buys at the ask and sells at the bid of the newest price", () => {
    const book = { bid: 49_999, ask: 50_001, at: NOW };
    const q = brokerQuote(50_000, "BTCUSDT");
    expect(marketFill("buy", "BTCUSDT", 49_000, book, 1, NOW)).toEqual({ price: q.ask });
    expect(marketFill("sell", "BTCUSDT", 51_000, book, 1, NOW)).toEqual({ price: q.bid });
  });

  it("refuses when price moved past the stop while you confirmed", () => {
    const book = { bid: 48_999, ask: 49_001, at: NOW };
    const r = marketFill("buy", "BTCUSDT", 49_500, book, undefined, NOW);
    expect("error" in r && r.error).toMatch(/past your stop loss/);
  });

  it("never fills without a price", () => {
    const r = marketFill("buy", "BTCUSDT", 1, undefined, undefined, NOW);
    expect("error" in r).toBe(true);
  });
});
