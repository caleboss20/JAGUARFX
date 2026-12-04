import { describe, expect, it } from "vitest";
import { checkAlerts, directionFor, reached, type PriceAlert } from "./price-alerts";

const alert = (over: Partial<PriceAlert>): PriceAlert => ({
  id: "a",
  symbol: "BTCUSDT",
  price: 100,
  direction: "above",
  createdAt: 0,
  ...over,
});

describe("price alerts", () => {
  it("decides the side from the price when it's set", () => {
    expect(directionFor(110, 100)).toBe("above");
    expect(directionFor(90, 100)).toBe("below");
    expect(directionFor(100, 100)).toBe("above");
  });

  it("rings when the price gets to the level from its side", () => {
    expect(reached({ price: 100, direction: "above" }, 99.9)).toBe(false);
    expect(reached({ price: 100, direction: "above" }, 100)).toBe(true);
    expect(reached({ price: 100, direction: "above" }, 101)).toBe(true);
    expect(reached({ price: 100, direction: "below" }, 100.1)).toBe(false);
    expect(reached({ price: 100, direction: "below" }, 99)).toBe(true);
  });

  it("rings once, stamps the time and price, and leaves other markets alone", () => {
    const list = [
      alert({ id: "up" }),
      alert({ id: "down", price: 90, direction: "below" }),
      alert({ id: "eth", symbol: "ETHUSDT" }),
    ];
    const prices: Record<string, number> = { BTCUSDT: 101 };
    const { next, rang } = checkAlerts(list, (s) => prices[s], 5);
    expect(rang.map((a) => a.id)).toEqual(["up"]);
    expect(next.find((a) => a.id === "up")).toMatchObject({ triggeredAt: 5, triggeredPrice: 101 });
    expect(next.find((a) => a.id === "down")?.triggeredAt).toBeUndefined();

    // Next tick: already rung, nothing new.
    const again = checkAlerts(next, (s) => prices[s], 6);
    expect(again.rang).toEqual([]);
    expect(again.next).toBe(next);
  });

  it("keeps only the newest 20 rung alerts", () => {
    const list = Array.from({ length: 25 }, (_, i) =>
      alert({ id: `old${i}`, triggeredAt: i + 1, triggeredPrice: 100 }),
    );
    list.push(alert({ id: "new" }));
    const { next } = checkAlerts(list, () => 200, 100);
    expect(next.filter((a) => a.triggeredAt)).toHaveLength(20);
    expect(next.some((a) => a.id === "new")).toBe(true);
    expect(next.some((a) => a.id === "old0")).toBe(false);
  });
});
