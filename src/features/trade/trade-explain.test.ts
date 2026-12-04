import { describe, expect, it } from "vitest";
import type { ClosedTrade } from "./paper-engine";
import { explainTrade } from "./trade-explain";

const base: ClosedTrade = {
  id: "t1",
  symbol: "BTCUSDT",
  side: "sell",
  size: 0.01,
  entry: 60_000,
  stopLoss: 60_000,
  initialStopLoss: 60_500,
  stopBeforeBreakeven: 60_500,
  openedAt: 0,
  exit: 60_009,
  closedAt: 1,
  reason: "stop-loss",
  pnl: -0.09,
  fees: 0,
};

describe("explainTrade", () => {
  it("explains a breakeven stop that slipped a little", () => {
    const e = explainTrade(base);
    expect(e.steps.map((s) => s.title)).toContain("You moved your stop to breakeven");
    expect(e.steps.some((s) => s.text.includes("slippage"))).toBe(true);
    expect(e.headline).toMatch(/^Breakeven did its job/);
    expect(e.lesson).toMatch(/about \$0/);
    expect(e.maths.at(-1)).toMatchObject({ label: "Your result", tone: "loss" });
  });

  it("says a take profit worked", () => {
    const e = explainTrade({
      ...base,
      side: "buy",
      stopLoss: 59_500,
      stopBeforeBreakeven: undefined,
      initialStopLoss: 59_500,
      takeProfit: 61_000,
      exit: 61_000,
      reason: "take-profit",
      pnl: 10,
    });
    expect(e.headline).toBe("Your plan worked: +$10.00.");
    expect(e.lesson).toBeUndefined();
  });
});
