import { describe, expect, it } from "vitest";
import { MARKETS } from "@/features/market/symbols";
import {
  arrangeWatchlist,
  compactName,
  readPins,
  splitQuote,
  stepMarket,
  togglePinned,
} from "./watchlist";

describe("arrangeWatchlist", () => {
  it("puts pinned markets first, in pin order, and groups the rest by kind", () => {
    const { pinned, groups } = arrangeWatchlist([...MARKETS], "", "all", ["EUR_USD", "BTCUSDT"]);
    expect(pinned.map((m) => m.symbol)).toEqual(["EUR_USD", "BTCUSDT"]);
    expect(groups.map((g) => g.label)).toEqual(["Crypto", "Forex"]);
    expect(groups.flatMap((g) => g.markets).some((m) => m.symbol === "BTCUSDT")).toBe(false);
  });

  it("searches with or without the slash, and by full name", () => {
    const find = (q: string) =>
      arrangeWatchlist([...MARKETS], q, "all", []).groups.flatMap((g) =>
        g.markets.map((m) => m.symbol),
      );
    expect(find("eurusd")).toContain("EUR_USD");
    expect(find("EUR/USD")).toContain("EUR_USD");
    expect(find("bitcoin")).toEqual(["BTCUSDT"]);
    expect(find("zzz")).toEqual([]);
  });

  it("filters by kind, or pinned only", () => {
    const forex = arrangeWatchlist([...MARKETS], "", "forex", ["BTCUSDT"]);
    expect(forex.groups.map((g) => g.label)).toEqual(["Forex"]);
    expect(forex.pinned).toEqual([]);
    const pinnedOnly = arrangeWatchlist([...MARKETS], "", "pinned", ["BTCUSDT"]);
    expect(pinnedOnly.pinned.map((m) => m.symbol)).toEqual(["BTCUSDT"]);
    expect(pinnedOnly.groups).toEqual([]);
  });
});

describe("splitQuote", () => {
  it("sets the forex pipette apart, never for crypto", () => {
    expect(splitQuote("1.07723", true)).toEqual({ main: "1.0772", pipette: "3" });
    expect(splitQuote("159.637", true)).toEqual({ main: "159.63", pipette: "7" });
    expect(splitQuote("46,602.78", false)).toEqual({ main: "46,602.78", pipette: "" });
    expect(splitQuote("3,650.0", true)).toEqual({ main: "3,650.0", pipette: "" });
  });
});

describe("compactName", () => {
  it("drops the slash", () => expect(compactName("EUR/USD")).toBe("EURUSD"));
});

describe("watchlist keys and pins", () => {
  it("steps through the list and stops at the ends", () => {
    const listed = ["A", "B", "C"];
    expect(stepMarket(listed, "B", 1)).toBe("C");
    expect(stepMarket(listed, "C", 1)).toBe("C");
    expect(stepMarket(listed, "A", -1)).toBe("A");
    expect(stepMarket(listed, "Z", 1)).toBe("A");
    expect(stepMarket([], "A", 1)).toBeNull();
  });
  it("pins on and off, and drops unknown or damaged pins", () => {
    expect(togglePinned(["BTCUSDT"], "ETHUSDT")).toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(togglePinned(["BTCUSDT"], "BTCUSDT")).toEqual([]);
    expect(readPins('["BTCUSDT","NOPE",5]')).toEqual(["BTCUSDT"]);
    expect(readPins("junk")).toEqual([]);
  });
});
