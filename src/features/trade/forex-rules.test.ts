import { describe, expect, it } from "vitest";
import { forexOpen, newYorkOffsetHours, sizeStep } from "@/features/market/symbols";
import { rolloversBetween } from "./paper-account";
import { computeTicket } from "./order-math";

const utc = (s: string) => Date.parse(s + "Z");

describe("New York time", () => {
  it("knows US daylight saving", () => {
    expect(newYorkOffsetHours(utc("2026-01-15T12:00:00"))).toBe(5);
    expect(newYorkOffsetHours(utc("2026-07-15T12:00:00"))).toBe(4);
    // 2026: DST starts Sunday 8 March, ends Sunday 1 November
    expect(newYorkOffsetHours(utc("2026-03-07T12:00:00"))).toBe(5);
    expect(newYorkOffsetHours(utc("2026-03-09T12:00:00"))).toBe(4);
    expect(newYorkOffsetHours(utc("2026-10-31T12:00:00"))).toBe(4);
    expect(newYorkOffsetHours(utc("2026-11-02T12:00:00"))).toBe(5);
  });
});

describe("forex hours (Sunday 5pm to Friday 5pm New York)", () => {
  it("winter: 22:00 UTC", () => {
    expect(forexOpen(utc("2026-01-16T21:59:00"))).toBe(true); // Friday
    expect(forexOpen(utc("2026-01-16T22:00:00"))).toBe(false);
    expect(forexOpen(utc("2026-01-18T21:59:00"))).toBe(false); // Sunday
    expect(forexOpen(utc("2026-01-18T22:00:00"))).toBe(true);
  });
  it("summer: 21:00 UTC", () => {
    expect(forexOpen(utc("2026-07-17T20:59:00"))).toBe(true);
    expect(forexOpen(utc("2026-07-17T21:00:00"))).toBe(false);
    expect(forexOpen(utc("2026-07-19T21:00:00"))).toBe(true);
    expect(forexOpen(utc("2026-07-18T12:00:00"))).toBe(false); // Saturday
  });
});

describe("forex swap rollover (5pm New York, triple Wednesday)", () => {
  it("charges once at 5pm New York, not at midnight UTC", () => {
    // Monday 12 Jan 2026 (winter): rollover at 22:00 UTC
    expect(
      rolloversBetween(utc("2026-01-12T21:00:00"), utc("2026-01-12T21:59:00"), "EUR_USD"),
    ).toBe(0);
    expect(
      rolloversBetween(utc("2026-01-12T21:00:00"), utc("2026-01-12T22:00:00"), "EUR_USD"),
    ).toBe(1);
    expect(
      rolloversBetween(utc("2026-01-12T22:30:00"), utc("2026-01-13T01:00:00"), "EUR_USD"),
    ).toBe(0);
  });
  it("summer rollover is 21:00 UTC", () => {
    expect(
      rolloversBetween(utc("2026-07-13T20:00:00"), utc("2026-07-13T21:00:00"), "EUR_USD"),
    ).toBe(1);
  });
  it("Wednesday counts three times", () => {
    expect(
      rolloversBetween(utc("2026-01-14T21:00:00"), utc("2026-01-14T23:00:00"), "XAU_USD"),
    ).toBe(3);
  });
  it("a full week is 7 nights, weekends free", () => {
    expect(
      rolloversBetween(utc("2026-01-12T12:00:00"), utc("2026-01-19T12:00:00"), "GBP_USD"),
    ).toBe(7);
    expect(
      rolloversBetween(utc("2026-01-16T23:00:00"), utc("2026-01-18T23:00:00"), "GBP_USD"),
    ).toBe(0);
  });
  it("crypto still rolls at 00:00 UTC every day", () => {
    expect(
      rolloversBetween(utc("2026-01-12T12:00:00"), utc("2026-01-19T12:00:00"), "BTCUSDT"),
    ).toBe(7);
    expect(rolloversBetween(utc("2026-01-17T23:00:00"), utc("2026-01-18T01:00:00"))).toBe(1);
  });
});

describe("lot steps", () => {
  it("forex trades in 0.01 lot (1,000 units), gold in 1 ounce", () => {
    expect(sizeStep("EUR_USD")).toBe(1000);
    expect(sizeStep("XAU_USD")).toBe(1);
    expect(sizeStep("BTCUSDT")).toBeNull();
  });
  it("forex size rounds down to whole micro lots", () => {
    const t = computeTicket({
      symbol: "EUR_USD",
      side: "buy",
      type: "market",
      entry: 1.1,
      marketPrice: 1.1,
      stopLoss: 1.097, // 30 pips
      riskPercent: 1,
      balance: 10_000, // $100 risk -> 33,333 units -> 33,000
      leverage: 50,
      freeMargin: 10_000,
    } as Parameters<typeof computeTicket>[0]);
    expect(t.size).toBe(33_000);
    expect(t.lossAtStop).toBeCloseTo(99, 6);
  });
});
