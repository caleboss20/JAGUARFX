import { describe, expect, it } from "vitest";
import { fromTemplate, periodNumbers, weekStart, type NoteTrade } from "./note-templates";

const t = (id: string, pnl: number, closedAt: number, symbol = "BTCUSDT"): NoteTrade => ({
  id,
  symbol,
  side: "buy",
  entry: 100,
  exit: 100 + pnl,
  stopLoss: 90,
  size: 1,
  pnl,
  closedAt,
  openedAt: closedAt - 1,
  reason: "manual",
});

describe("periodNumbers", () => {
  it("says so when there are no trades", () => {
    expect(periodNumbers([], {}, 0, 10)).toContain("No closed trades");
  });
  it("counts trades, win rate, R, plan-follow and mistakes", () => {
    const trades = [t("a", 20, 1), t("b", -10, 2, "EUR_USD"), t("c", 10, 99)];
    const out = periodNumbers(
      trades,
      {
        a: { followedPlan: true, mistakes: ["None"] },
        b: { followedPlan: false, mistakes: ["FOMO"] },
      },
      0,
      10,
    );
    expect(out).toContain("Trades: 2 (1 won, 1 lost)");
    expect(out).toContain("Win rate: 50%");
    expect(out).toContain("Result: +$10.00");
    expect(out).toContain("Best trade: +2.00R");
    expect(out).toContain("Followed my plan: 50%");
    expect(out).toContain("FOMO (1×)");
    expect(out).toContain("Best market: BTCUSDT · Worst market: EUR_USD");
  });
});

describe("templates", () => {
  it("weeks start on Monday", () => {
    const wed = new Date(2026, 11, 2, 15).getTime(); // Wed 2 Dec 2026
    expect(new Date(weekStart(wed)).getDate()).toBe(30); // Mon 30 Nov
  });
  it("fills the weekly review with this week's numbers", () => {
    const now = new Date(2026, 11, 2, 15).getTime();
    const n = fromTemplate("weekly", now, [t("a", 5, now - 1000)], {});
    expect(n.title).toMatch(/^Weekly review/);
    expect(n.body).toContain("Trades: 1 (1 won, 0 lost)");
  });
});
