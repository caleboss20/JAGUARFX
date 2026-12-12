import { expect, it } from "vitest";
import { isOffered, marketInfo, MARKETS } from "./symbols";

it("gold isn't offered for now, but old gold trades still read", () => {
  expect(isOffered("XAU_USD")).toBe(false);
  expect(MARKETS.some((m) => m.symbol === "XAU_USD")).toBe(false);
  expect(marketInfo("XAU_USD")?.displayName).toBe("XAU/USD");
  expect(isOffered("EUR_USD")).toBe(true);
  expect(isOffered("BTCUSDT")).toBe(true);
});

it("counts pips for forex, nothing for crypto", async () => {
  const { pipsFor } = await import("./symbols");
  expect(pipsFor("EUR_USD", 0.0025)).toBeCloseTo(25);
  expect(pipsFor("USD_JPY", -0.5)).toBeCloseTo(50);
  expect(pipsFor("BTCUSDT", 100)).toBeNull();
});
