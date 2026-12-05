/** A stop moved further away is recorded on the trade (journal, Mirror, mistakes ledger). */
import { describe, expect, it } from "vitest";
import { getPaperState, placeOrder, resetAccount, updatePosition } from "./paper-engine";

describe("moving a stop further away", () => {
  it("is allowed and recorded with the extra dollars at risk", () => {
    resetAccount(10_000);
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 50_000,
      size: 0.01,
      stopLoss: 49_000,
      leverage: 10,
    });
    const id = getPaperState().positions[0].id;
    expect(updatePosition(id, { stopLoss: 48_000 }, 49_500)).toBeNull();
    const p = getPaperState().positions[0];
    expect(p.stopLoss).toBe(48_000);
    expect(p.stopMoves).toHaveLength(1);
    expect(p.stopMoves![0]).toMatchObject({ from: 49_000, to: 48_000 });
    expect(p.stopMoves![0].extra).toBeCloseTo(10, 0); // 0.01 BTC x $1,000 further

    // Tightening is not a "move further": nothing new recorded.
    updatePosition(id, { stopLoss: 49_200 }, 49_500);
    expect(getPaperState().positions[0].stopMoves).toHaveLength(1);
  });
});
