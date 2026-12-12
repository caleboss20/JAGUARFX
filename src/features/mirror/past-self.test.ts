import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import { pastSelf, pastSelfLine } from "./past-self";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 12);
let n = 0;
/** A long trade risking $10 (1R), closed `daysAgo` days ago. */
const trade = (daysAgo: number, pnl: number, p: Partial<MirrorTrade> = {}): MirrorTrade => ({
  id: `t${++n}`,
  symbol: "BTCUSDT",
  side: "buy",
  entry: 100,
  exit: 100,
  stopLoss: 90,
  initialStopLoss: 90,
  size: 1,
  pnl,
  openedAt: NOW - daysAgo * DAY - 3_600_000,
  closedAt: NOW - daysAgo * DAY,
  reason: "manual",
  ...p,
});

describe("you against your past self", () => {
  it("compares the last 30 days with the 30 before", () => {
    const then = [
      trade(40, -20, { stopLoss: 80 }), // a widened stop
      trade(45, 10),
      trade(50, -10),
    ];
    const now = [trade(5, 20), trade(10, -10), trade(15, 20)];
    const r = pastSelf([...then, ...now], {}, NOW)!;
    const by = Object.fromEntries(r.metrics.map((m) => [m.id, m]));
    expect(by.rules.then).toBeCloseTo(2 / 3);
    expect(by.rules.now).toBe(1);
    expect(by.rules.change).toBe("better");
    expect(by.net.now).toBe(30);
    expect(by.net.change).toBe("better");
    expect(pastSelfLine(r.metrics)).toMatch(/kept your rules more/);
  });

  it("calls out profit made by breaking rules", () => {
    const then = [trade(40, 10), trade(45, 10), trade(50, -10)];
    const now = [trade(5, 50, { stopLoss: 70 }), trade(10, 40, { stopLoss: 70 }), trade(15, 10)];
    const r = pastSelf([...then, ...now], {}, NOW)!;
    expect(pastSelfLine(r.metrics)).toMatch(/Profit from broken rules doesn't last/);
  });

  it("waits until both months have a few trades", () => {
    expect(pastSelf([trade(5, 10), trade(40, 10)], {}, NOW)).toBeNull();
  });
});
