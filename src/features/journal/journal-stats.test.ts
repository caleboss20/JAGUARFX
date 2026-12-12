import { describe, expect, it } from "vitest";
import {
  byDay,
  dayKey,
  formatIn,
  heatLevel,
  inMonth,
  monthGrid,
  newestFirst,
  rDistribution,
  summarize,
  valueIn,
  weeksOf,
  type StatTrade,
} from "./journal-stats";

/** A buy risking $5 (entry 100, stop 95, size 1) that closed with `pnl`, on a local date. */
const trade = (id: string, pnl: number, y: number, m: number, d: number): StatTrade => {
  const closedAt = new Date(y, m, d, 12).getTime();
  return {
    id,
    side: "buy",
    entry: 100,
    exit: 100 + pnl,
    stopLoss: 95,
    initialStopLoss: 95,
    takeProfit: 110,
    size: 1,
    pnl,
    openedAt: closedAt - 3_600_000,
    closedAt,
    reason: pnl > 0 ? "take-profit" : "stop-loss",
  };
};

const trades = [
  trade("a", 10, 2026, 11, 1), // +2R, Tue Dec 1
  trade("b", -5, 2026, 11, 1), // -1R, same day
  trade("c", -5, 2026, 11, 3), // -1R
  trade("d", 15, 2026, 10, 30), // +3R, November
];

describe("units", () => {
  it("shows a result in $, % of the starting balance, or R", () => {
    expect(valueIn(trades[0], "$", 10_000)).toBe(10);
    expect(valueIn(trades[0], "%", 10_000)).toBeCloseTo(0.1);
    expect(valueIn(trades[0], "R", 10_000)).toBe(2);
  });
  it("formats with a sign", () => {
    expect(formatIn(1234.5, "$")).toBe("+$1,234.50");
    expect(formatIn(-0.4, "%")).toBe("−0.40%");
    expect(formatIn(0, "R")).toBe("0.00R");
  });
});

describe("heatLevel", () => {
  it("gets deeper with bigger days, like GitHub's contribution graph", () => {
    expect(heatLevel(500, 500)).toBe(4);
    expect(heatLevel(30, 500)).toBe(1);
    expect(heatLevel(-450, 500)).toBe(4);
    expect(heatLevel(-54, 500)).toBe(1);
    expect(heatLevel(260, 500)).toBe(3);
    expect(heatLevel(0, 500)).toBe(0);
  });
});

describe("byDay", () => {
  it("adds up each local day", () => {
    const days = byDay(trades, "$", 10_000);
    expect(days.get(dayKey(new Date(2026, 11, 1).getTime()))).toEqual({
      trades: 2,
      wins: 1,
      total: 5,
      sequence: [true, false], // same close time: kept in the order given
    });
    expect(days.size).toBe(3);
  });
  it("keeps each day's wins and losses in the order they closed", () => {
    const at = (id: string, pnl: number, hour: number): StatTrade => ({
      ...trade(id, pnl, 2026, 11, 2),
      closedAt: new Date(2026, 11, 2, hour).getTime(),
    });
    // Given newest first (like the account), read back oldest first.
    const day = byDay([at("e", 9, 15), at("d", -5, 11), at("c", -5, 9)], "$", 10_000);
    expect(day.get("2026-12-02")?.sequence).toEqual([false, false, true]);
  });
});

describe("monthGrid", () => {
  it("covers whole weeks starting on Monday", () => {
    const grid = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(grid.length % 7).toBe(0);
    expect(grid[0].getDay()).toBe(1); // Monday
    expect(grid[0].getDate()).toBe(30); // Mon Nov 30
    expect(grid.some((d) => d.getMonth() === 11 && d.getDate() === 31)).toBe(true);
  });
});

describe("summarize", () => {
  const dec = inMonth(trades, 2026, 11);
  it("keeps only the month's trades", () => {
    expect(dec.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
  it("computes win rate, averages, best / worst and expectancy", () => {
    const s = summarize(dec, "$", 10_000);
    expect(s.trades).toBe(3);
    expect(s.wins).toBe(1);
    expect(s.losses).toBe(2);
    expect(s.winRate).toBeCloseTo(33.33, 1);
    expect(s.avgWin).toBe(10);
    expect(s.avgLoss).toBe(-5);
    expect(s.best).toBe(10);
    expect(s.worst).toBe(-5);
    expect(s.total).toBe(0);
    expect(s.expectancyR).toBe(0); // (+2 - 1 - 1) / 3
  });
  it("is all zeros with no trades", () => {
    expect(summarize([], "R", 10_000)).toMatchObject({ trades: 0, winRate: 0, best: 0 });
  });
});

describe("rDistribution", () => {
  it("buckets results by R", () => {
    // -1R twice -> "−2 to −1R"; +2R -> "≥ 2R"; +3R -> "≥ 2R"
    expect(rDistribution(trades)).toEqual([0, 2, 0, 0, 0, 2]);
  });
});

describe("weeksOf", () => {
  it("sums each week of the month, ignoring other months' days", () => {
    const grid = monthGrid(2026, 11);
    const weeks = weeksOf(grid, byDay(trades, "$", 10_000), 11);
    expect(weeks[0]).toMatchObject({ index: 1, days: 2, trades: 3, total: 0, from: 1, to: 6 }); // Nov 30 is excluded
    expect(weeks[1].trades).toBe(0);
  });
});

describe("newestFirst (last in, first out)", () => {
  it("puts the trade closed most recently on top, whatever order they were saved in", () => {
    const t = (id: string, openedAt: number, closedAt: number) => ({ id, openedAt, closedAt });
    const saved = [t("a", 1, 10), t("c", 5, 30), t("b", 2, 20), t("d", 6, 30)];
    expect(newestFirst(saved).map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
    expect(saved[0].id).toBe("a"); // the saved list itself is untouched
  });
});
