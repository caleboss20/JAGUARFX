import { expect, it } from "vitest";
import { isOffered, marketInfo, MARKETS } from "./symbols";

it("gold isn't offered for now, but old gold trades still read", () => {
  expect(isOffered("XAU_USD")).toBe(false);
  expect(MARKETS.some((m) => m.symbol === "XAU_USD")).toBe(false);
  expect(marketInfo("XAU_USD")?.displayName).toBe("XAU/USD");
  expect(isOffered("EUR_USD")).toBe(true);
  expect(isOffered("BTCUSDT")).toBe(true);
});
