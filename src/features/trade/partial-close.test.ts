/** Closing part of a trade by hand: the part banks now, the rest runs, one trade in the journal. */
import { describe, expect, it } from "vitest";
import {
  closePartial,
  closePosition,
  getPaperState,
  placeOrder,
  resetAccount,
} from "./paper-engine";

describe("close part of a trade by hand", () => {
  it("banks half now and still ends as one trade", () => {
    resetAccount(10_000);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 50_000,
      size: 0.02,
      stopLoss: 49_000,
      takeProfit: 53_000,
      leverage: 10,
    });
    const id = getPaperState().positions[0].id;
    const before = getPaperState().balance;

    closePartial(id, 0.5, 51_000);
    const s = getPaperState();
    expect(s.positions[0].size).toBeCloseTo(0.01, 10);
    expect(s.positions[0].parts?.[0]).toMatchObject({ manual: true });
    expect(s.balance).toBeGreaterThan(before); // ~+$10 banked, minus fees
    expect(s.positions[0].stopLoss).toBe(49_000); // the rest keeps its stop

    closePosition(id, 52_000);
    const after = getPaperState();
    expect(after.positions).toHaveLength(0);
    expect(after.closed).toHaveLength(1);
    const t = after.closed[0];
    expect(t.size).toBeCloseTo(0.02, 10); // the whole trade
    // ~$10 from the first half + ~$20 from the second, minus fees.
    expect(t.pnl).toBeGreaterThan(25);
    expect(t.pnl).toBeLessThan(30);
  });

  it("closing 100% is a normal close", () => {
    resetAccount(10_000);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "sell",
      type: "market",
      price: 50_000,
      size: 0.01,
      stopLoss: 51_000,
      leverage: 10,
    });
    closePartial(getPaperState().positions[0].id, 1, 49_000);
    expect(getPaperState().positions).toHaveLength(0);
  });
});
