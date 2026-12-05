import { describe, expect, it } from "vitest";
import type { Bar } from "./hunt";
import { lostLookalike } from "./lost-setups";

const wave = (k: number, base: number): Bar[] =>
  Array.from({ length: 30 }, (_, i) => {
    const c = base + Math.sin(i / k) * base * 0.01 + i * base * 0.0005;
    return { t: i, o: c, h: c * 1.001, l: c * 0.999, c };
  });
const trade = (id: string, side: "buy" | "sell", pnl: number) => ({
  id,
  symbol: "BTCUSDT",
  side,
  pnl,
  openedAt: 0,
  closedAt: 0,
});

describe("lostLookalike", () => {
  it("finds a losing trade with the same shape and side, at any price level", () => {
    const now = wave(3, 43_000);
    const m = lostLookalike(now, "sell", [
      { trade: trade("a", "sell", -82), bars: wave(3, 41_000) },
      { trade: trade("b", "sell", -20), bars: wave(0.7, 41_000) },
    ]);
    expect(m?.trade.id).toBe("a");
    expect(m!.score).toBeGreaterThanOrEqual(80);
  });
  it("ignores winners and the other direction", () => {
    const now = wave(3, 43_000);
    expect(
      lostLookalike(now, "sell", [
        { trade: trade("w", "sell", 50), bars: wave(3, 41_000) },
        { trade: trade("l", "buy", -50), bars: wave(3, 41_000) },
      ]),
    ).toBeNull();
  });
});
