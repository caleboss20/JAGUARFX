/** "This is 3× the size of the trade you just lost" (size-after-loss.ts). */
import { describe, expect, it } from "vitest";
import {
  AFTER_LOSS_WINDOW_MS,
  riskPercentBack,
  sizeUpAfterLoss,
  timesText,
} from "./size-after-loss";

const now = Date.UTC(2026, 11, 18, 12);
const MIN = 60_000;
/** A BTC buy with a $100 stop distance on 1 BTC = $100 at risk. */
const trade = (p: { pnl: number; closedAt: number; stopLoss?: number }) => ({
  symbol: "BTCUSDT",
  side: "buy" as const,
  entry: 50_000,
  exit: 50_000 + p.pnl,
  stopLoss: p.stopLoss ?? 49_900,
  size: 1,
  pnl: p.pnl,
  openedAt: p.closedAt - 30 * MIN,
  closedAt: p.closedAt,
  reason: (p.pnl < 0 ? "stop-loss" : "take-profit") as "stop-loss" | "take-profit",
});

describe("sizeUpAfterLoss", () => {
  it("warns when this order risks 3× the trade you just lost", () => {
    const w = sizeUpAfterLoss([trade({ pnl: -100, closedAt: now - 20 * MIN })], {
      now,
      riskUsd: 300,
    });
    expect(w).toEqual({ times: 3, ratio: 3, minutesAgo: 20, lastRiskUsd: 100, lostUsd: 100 });
  });

  it("looks only at your latest trade: a win since then clears it", () => {
    const closed = [
      trade({ pnl: -100, closedAt: now - 30 * MIN }),
      trade({ pnl: 80, closedAt: now - 10 * MIN }),
    ];
    expect(sizeUpAfterLoss(closed, { now, riskUsd: 300 })).toBeNull();
  });

  it("stays quiet for a normal size change, or long after the loss", () => {
    const loss = [trade({ pnl: -100, closedAt: now - 20 * MIN })];
    expect(sizeUpAfterLoss(loss, { now, riskUsd: 150 })).toBeNull();
    const old = [trade({ pnl: -100, closedAt: now - AFTER_LOSS_WINDOW_MS - MIN })];
    expect(sizeUpAfterLoss(old, { now, riskUsd: 500 })).toBeNull();
  });

  it("counts a last trade with no stop by what it lost", () => {
    const noStop = [trade({ pnl: -50, closedAt: now - 5 * MIN, stopLoss: 50_000 })];
    expect(sizeUpAfterLoss(noStop, { now, riskUsd: 200 })).toMatchObject({
      times: 4,
      lastRiskUsd: 50,
    });
  });

  it("needs a trade and a risk to compare", () => {
    expect(sizeUpAfterLoss([], { now, riskUsd: 300 })).toBeNull();
    expect(
      sizeUpAfterLoss([trade({ pnl: -100, closedAt: now - MIN })], { now, riskUsd: 0 }),
    ).toBeNull();
  });
});

describe("the fix and the words", () => {
  it("brings the risk % back to the last trade's risk, never a hair above", () => {
    expect(riskPercentBack(3, { ratio: 3 })).toBe(1);
    expect(riskPercentBack(1, { ratio: 3 })).toBe(0.33);
    expect(riskPercentBack(0, { ratio: 3 })).toBeUndefined();
  });
  it("writes 3× and 2.5×", () => {
    expect(timesText(3)).toBe("3×");
    expect(timesText(2.5)).toBe("2.5×");
  });
});
