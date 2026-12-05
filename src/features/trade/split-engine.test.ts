/** Split take-profit in the engine: parts close, the trade stays one trade, money adds up. */
import { describe, expect, it } from "vitest";
import { getPaperState, onPrice, placeOrder, resetAccount } from "./paper-engine";

describe("take profit in parts", () => {
  it("closes half at 1R, moves the stop to breakeven, the rest at the target: one trade", () => {
    resetAccount(10_000);
    const start = getPaperState().balance;
    const err = placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 100_000,
      size: 0.1,
      stopLoss: 99_000,
      takeProfit: 102_000,
      leverage: 10,
      parts: [{ price: 101_000, share: 0.5 }],
      beAfterFirst: true,
    });
    expect(err).toBeNull();
    // Price reaches 1R: half closes, stop goes to entry.
    onPrice("BTCUSDT", 101_050);
    let s = getPaperState();
    expect(s.positions[0].size).toBeCloseTo(0.05);
    expect(s.positions[0].stopLoss).toBe(100_000);
    // Price reaches the target: the rest closes; ONE closed trade for the whole order.
    onPrice("BTCUSDT", 102_100);
    s = getPaperState();
    expect(s.positions).toHaveLength(0);
    const t = s.closed[0];
    expect(t.size).toBeCloseTo(0.1);
    expect(t.exit).toBeCloseTo(101_500); // average of 101,000 and 102,000
    // $50 + $100 before fees; the balance moved by exactly the trade's result.
    expect(t.pnl).toBeCloseTo(150 - t.fees, 6);
    expect(s.balance - start).toBeCloseTo(t.pnl, 6);
  });
});
