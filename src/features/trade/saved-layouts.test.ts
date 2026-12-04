import { describe, expect, it } from "vitest";
import { readLayouts } from "./components/saved-layouts";

const good = {
  name: "Scalping BTC",
  savedAt: 1,
  count: 2,
  panes: [
    { symbol: "BTCUSDT", interval: "1m" },
    { symbol: "BTCUSDT", interval: "7m" },
  ],
  active: 0,
  chartType: "candles",
  indicators: "",
  showVolume: false,
};

describe("readLayouts", () => {
  it("reads saved layouts, custom timeframes included", () => {
    expect(readLayouts(JSON.stringify([good]))).toHaveLength(1);
  });
  it("drops layouts with a market or timeframe Jaguar no longer has", () => {
    const bad = { ...good, name: "Old", panes: [{ symbol: "NOPE", interval: "1m" }] };
    const odd = { ...good, name: "Odd", panes: [{ symbol: "BTCUSDT", interval: "zz" }] };
    expect(readLayouts(JSON.stringify([good, bad, odd])).map((l) => l.name)).toEqual([
      "Scalping BTC",
    ]);
  });
  it("survives empty or broken storage", () => {
    expect(readLayouts("")).toEqual([]);
    expect(readLayouts("{oops")).toEqual([]);
    expect(readLayouts('{"a":1}')).toEqual([]);
  });
});
