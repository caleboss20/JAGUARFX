import { describe, expect, it } from "vitest";
import { computeStreak } from "./streak";

/** Noon, N days before 10 June 2026. */
const day = (n: number) => new Date(2026, 5, 10 - n, 12).getTime();
const now = new Date(2026, 5, 10, 18).getTime();

describe("computeStreak", () => {
  it("counts days in a row ending today", () => {
    const s = computeStreak([day(0), day(1), day(2), day(4)], now);
    expect(s.current).toBe(3);
    expect(s.doneToday).toBe(true);
    expect(s.best).toBe(3);
    expect(s.week.map((d) => d.active)).toEqual([false, false, true, false, true, true, true]);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    const s = computeStreak([day(1), day(2)], now);
    expect(s.current).toBe(2);
    expect(s.doneToday).toBe(false);
  });
  it("resets after a missed day, but remembers the best", () => {
    const s = computeStreak([day(2), day(3), day(4), day(5)], now);
    expect(s.current).toBe(0);
    expect(s.best).toBe(4);
  });
  it("counts several trades in one day once", () => {
    expect(computeStreak([day(0), day(0) + 1000, day(0) + 2000], now).current).toBe(1);
  });
});
