/** Candle ink on a chart background you chose (chart-palette.ts). */
import { describe, expect, it } from "vitest";
import { isDarkColor, onBackground } from "./chart-palette";

const darkApp = { surface: "#121214", foreground: "#ededed", profit: "#22c55e" };

describe("onBackground", () => {
  it("draws pure black on a white chart, even when the app is dark (like TradingView)", () => {
    expect(onBackground(darkApp, "#ffffff")).toEqual({
      ...darkApp,
      surface: "#ffffff",
      foreground: "#000000",
    });
  });

  it("draws white on a dark chart", () => {
    expect(onBackground(darkApp, "#0a0a0b").foreground).toBe("#ffffff");
  });

  it("keeps the app's colours with Jaguar's own background", () => {
    expect(onBackground(darkApp, null)).toBe(darkApp);
  });
});

describe("isDarkColor", () => {
  it("tells dark from light, and treats other formats as light", () => {
    expect(isDarkColor("#0f1724")).toBe(true);
    expect(isDarkColor("#fbf7ee")).toBe(false);
    expect(isDarkColor("rgb(0,0,0)")).toBe(false);
  });
});
