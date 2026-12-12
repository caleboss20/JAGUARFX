/** Cross pairs: their money is turned into dollars with a helper rate, never guessed. */
import { afterEach, describe, expect, it } from "vitest";
import { canPriceInUsd, helperOf, quoteToUsd, setLiveRates, valueUsd, withRates } from "./symbols";

afterEach(() => setLiveRates(() => undefined));

describe("cross pairs in dollars", () => {
  it("yen pairs divide by USD/JPY, EUR/GBP multiplies by GBP/USD", () => {
    setLiveRates((s) => ({ USD_JPY: 150, GBP_USD: 1.25 })[s]);
    // 10,000 yen at USD/JPY 150 = $66.67.
    expect(10_000 * quoteToUsd("GBP_JPY", 190)).toBeCloseTo(66.6667, 3);
    expect(quoteToUsd("EUR_JPY", 160)).toBeCloseTo(1 / 150);
    // 100 pounds at GBP/USD 1.25 = $125.
    expect(100 * quoteToUsd("EUR_GBP", 0.86)).toBeCloseTo(125);
    // A position's value: 1 lot of GBP/JPY at 190 = 19,000,000 yen = $126,666.67.
    expect(valueUsd("GBP_JPY", 100_000, 190)).toBeCloseTo(126_666.67, 1);
  });

  it("never guesses: no helper rate means NaN and canPriceInUsd is false", () => {
    expect(canPriceInUsd("GBP_JPY")).toBe(false);
    expect(Number.isNaN(quoteToUsd("GBP_JPY", 190))).toBe(true);
    setLiveRates((s) => (s === "USD_JPY" ? 0 : undefined));
    expect(canPriceInUsd("GBP_JPY")).toBe(false);
  });

  it("dollar pairs and crypto don't need a helper", () => {
    expect(canPriceInUsd("EUR_USD")).toBe(true);
    expect(canPriceInUsd("BTCUSDT")).toBe(true);
    expect(quoteToUsd("USD_JPY", 150)).toBeCloseTo(1 / 150);
    expect(helperOf("EUR_USD")).toBeNull();
    expect(helperOf("GBP_JPY")).toBe("USD_JPY");
  });

  it("a replay uses the rate at that moment, then the live one comes back", () => {
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    const then = withRates(
      (s) => (s === "USD_JPY" ? 140 : undefined),
      () => quoteToUsd("GBP_JPY", 190),
    );
    expect(then).toBeCloseTo(1 / 140);
    expect(quoteToUsd("GBP_JPY", 190)).toBeCloseTo(1 / 150);
  });

  it("the previous rates come back even if the work fails", () => {
    setLiveRates((s) => (s === "USD_JPY" ? 150 : undefined));
    expect(() =>
      withRates(
        () => 1,
        () => {
          throw new Error("x");
        },
      ),
    ).toThrow();
    expect(quoteToUsd("GBP_JPY", 190)).toBeCloseTo(1 / 150);
  });
});
