import { describe, expect, it } from "vitest";
import { newsLockEvent } from "./news-lock";

const at = Date.UTC(2026, 11, 5, 13, 30);
const cpi = {
  id: "1",
  title: "CPI y/y",
  currency: "USD",
  at,
  impact: "high" as const,
  forecast: "",
  previous: "",
};
const small = { ...cpi, id: "2", impact: "low" as const };
const eur = { ...cpi, id: "3", currency: "JPY" };

describe("news lock", () => {
  it("locks from N minutes before to N minutes after a big report for the market", () => {
    expect(newsLockEvent([cpi], at - 9 * 60_000, "EUR_USD", 10)?.id).toBe("1");
    expect(newsLockEvent([cpi], at + 9 * 60_000, "EUR_USD", 10)?.id).toBe("1");
    expect(newsLockEvent([cpi], at - 11 * 60_000, "EUR_USD", 10)).toBeUndefined();
    expect(newsLockEvent([cpi], at + 11 * 60_000, "EUR_USD", 10)).toBeUndefined();
  });
  it("ignores small news and other markets' news", () => {
    expect(newsLockEvent([small], at, "EUR_USD", 10)).toBeUndefined();
    expect(newsLockEvent([eur], at, "EUR_USD", 10)).toBeUndefined();
  });
});
