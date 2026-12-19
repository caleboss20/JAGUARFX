/**
 * Every trade records how it opened: at market, or from a waiting limit or stop
 * order. Two of the three copies of the trade rules open trades (the engine and the
 * server watch; catch-up hands its fills to the engine), and both must say the same.
 */
import { describe, expect, it } from "vitest";
import { getPaperState, onPrice, placeOrder, resetAccount, type PaperState } from "./paper-engine";
import { watchMarket } from "./server-watch";
import type { MidCandle } from "./catch-up";

const MIN = 60_000;
const order = {
  symbol: "BTCUSDT",
  displayName: "BTC/USD",
  side: "buy" as const,
  size: 0.01,
  stopLoss: 40_000,
  leverage: 10,
};

describe("how a trade opened", () => {
  it("a market order says market", () => {
    resetAccount(10_000);
    expect(placeOrder({ ...order, type: "market", price: 48_000 })).toBeNull();
    expect(getPaperState().positions[0].entryType).toBe("market");
  });

  it("a buy limit says limit once price comes down to it, and keeps it when it closes", () => {
    resetAccount(10_000);
    expect(placeOrder({ ...order, type: "limit", price: 47_000 })).toBeNull();
    expect(getPaperState().positions).toHaveLength(0);
    onPrice("BTCUSDT", 46_900);
    expect(getPaperState().positions[0].entryType).toBe("limit");
    onPrice("BTCUSDT", 39_000); // through the stop
    expect(getPaperState().closed[0].entryType).toBe("limit");
  });

  it("a buy stop says stop once price rises to it", () => {
    resetAccount(10_000);
    onPrice("BTCUSDT", 48_000);
    expect(placeOrder({ ...order, type: "stop", price: 49_000 })).toBeNull();
    onPrice("BTCUSDT", 49_100);
    expect(getPaperState().positions[0].entryType).toBe("stop");
  });

  it("the server watch, filling while no tab is open, says the same", () => {
    const t0 = new Date(2026, 11, 5, 1, 0).getTime();
    const s: PaperState = {
      startingBalance: 10_000,
      balance: 10_000,
      positions: [],
      closed: [],
      pending: [
        {
          id: "o1",
          symbol: "BTCUSDT",
          side: "sell",
          type: "stop",
          price: 47_000,
          size: 0.01,
          stopLoss: 48_000,
          takeProfit: 45_000,
          createdAt: t0,
        },
      ],
    };
    const c = (i: number, low: number, high: number): MidCandle => ({
      time: t0 + i * MIN,
      open: (low + high) / 2,
      high,
      low,
      close: (low + high) / 2,
    });
    const r = watchMarket(s, "BTCUSDT", [c(1, 47_200, 47_600), c(2, 46_800, 47_300)], MIN, 0);
    expect(r.filled).toEqual(["o1"]);
    expect(r.state.positions[0].entryType).toBe("stop");
  });
});

describe("in words", () => {
  it("names the side and the order type, and only the side for older trades", async () => {
    const { orderText } = await import("./entry-text");
    expect(orderText("buy", "limit")).toBe("Buy limit");
    expect(orderText("sell", "stop")).toBe("Sell stop");
    expect(orderText("buy", "market")).toBe("Buy at market");
    expect(orderText("sell")).toBe("Sell");
  });
});
