import { describe, expect, it } from "vitest";
import { forexOpen, isForex } from "./symbols";
import { brokerQuote, leverageOptions, spreadFor } from "@/features/trade/paper-account";

const utc = (iso: string) => Date.parse(`${iso}Z`);

describe("forex market hours", () => {
  it("is closed from Friday 22:00 to Sunday 22:00 UTC", () => {
    expect(forexOpen(utc("2026-12-04T21:59"))).toBe(true); // Friday
    expect(forexOpen(utc("2026-12-04T22:00"))).toBe(false);
    expect(forexOpen(utc("2026-12-05T12:00"))).toBe(false); // Saturday
    expect(forexOpen(utc("2026-12-06T21:59"))).toBe(false); // Sunday
    expect(forexOpen(utc("2026-12-06T22:00"))).toBe(true);
    expect(forexOpen(utc("2026-12-02T03:00"))).toBe(true); // Wednesday
  });
});

describe("forex pricing", () => {
  it("knows forex symbols", () => {
    expect(isForex("EUR_USD")).toBe(true);
    expect(isForex("BTCUSDT")).toBe(false);
  });
  it("uses a spread in pips for forex", () => {
    expect(spreadFor(1.16, "EUR_USD")).toBeCloseTo(0.0001); // 1 pip
    const q = brokerQuote(1.16, "EUR_USD");
    expect(q.ask - q.bid).toBeCloseTo(0.0001);
  });
  it("offers forex leverage up to 100:1", () => {
    expect(leverageOptions("EUR_USD")).toContain(50);
    expect(leverageOptions("BTCUSDT")).not.toContain(100);
  });
});
