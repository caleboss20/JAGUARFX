import { describe, expect, it } from "vitest";
import { goalProgress, newMilestones, periodEnd, readGoals } from "./goals";

// Saturday 12 Dec 2026, local time.
const now = new Date(2026, 11, 12, 10).getTime();
const at = (m: number, d: number) => new Date(2026, m, d, 12).getTime();

describe("goals", () => {
  const goal = { amount: 1000, from: "2026-12-01", to: "2026-12-31" };
  it("counts only the trades closed inside the goal's dates", () => {
    const p = goalProgress(
      goal,
      [
        { pnl: 300, closedAt: at(11, 5) },
        { pnl: -50, closedAt: at(11, 10) },
        { pnl: 999, closedAt: at(10, 30) }, // November: doesn't count
      ],
      now,
    );
    expect(p.made).toBe(250);
    expect(p.pct).toBe(25);
    expect(p.daysLeft).toBe(20); // 12 to 31 December, today included
    expect(p.reached).toBe(false);
  });
  it("never shows a negative bar, and knows when time is up", () => {
    expect(goalProgress(goal, [{ pnl: -200, closedAt: at(11, 5) }], now).pct).toBe(0);
    expect(goalProgress({ ...goal, to: "2026-12-10" }, [], now)).toMatchObject({
      daysLeft: 0,
      over: true,
    });
  });
  it("announces each milestone once", () => {
    expect(newMilestones({ told: [] }, 60)).toEqual([25, 50]);
    expect(newMilestones({ told: [25, 50] }, 60)).toEqual([]);
    expect(newMilestones({ told: [25, 50] }, 100)).toEqual([75, 100]);
  });
  it("by when: this week, this month, 3 months, this year", () => {
    expect(periodEnd("week", now)).toBe("2026-12-13");
    expect(periodEnd("month", now)).toBe("2026-12-31");
    expect(periodEnd("3months", now)).toBe("2027-03-12");
    expect(periodEnd("year", now)).toBe("2026-12-31");
  });
  it("reads damaged saves as no goals", () => {
    expect(readGoals("{oops")).toEqual([]);
    expect(readGoals('[{"id":"a","amount":-5,"from":"2026-12-01","to":"2026-12-31"}]')).toEqual([]);
  });
});
