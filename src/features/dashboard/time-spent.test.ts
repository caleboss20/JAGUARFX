import { describe, expect, it } from "vitest";
import { addTick, formatDuration, NO_TIME, readTimeSpent, summarize, TICK_MS } from "./time-spent";

// Thursday 10 Dec 2026, 10:00 local time.
const at = (day: number, h = 10, m = 0, s = 0) => new Date(2026, 11, day, h, m, s).getTime();

describe("counting time", () => {
  it("adds each tick to today, and to chart time when on a chart", () => {
    let s = addTick(NO_TIME, at(10), true);
    s = addTick(s, at(10) + TICK_MS, false);
    expect(s.days["2026-12-10"]).toEqual([30, 15]);
  });

  it("never counts a sleeping laptop: at most one and a half ticks", () => {
    let s = addTick(NO_TIME, at(10), false);
    s = addTick(s, at(10, 18), false); // 8 hours later
    expect(s.days["2026-12-10"][0]).toBe(15 + 23);
  });

  it("two open tabs count once", () => {
    const one = addTick(NO_TIME, at(10), true);
    expect(addTick(one, at(10) + 2_000, true)).toBe(one);
  });

  it("reads damaged saves as nothing", () => {
    expect(readTimeSpent("{oops")).toEqual(NO_TIME);
    expect(readTimeSpent('{"days":{"bad":[1,2],"2026-12-10":[60,"x"]},"last":5}')).toEqual({
      days: { "2026-12-10": [60, 0] },
      last: 5,
    });
  });
});

describe("adding it up", () => {
  const s = {
    days: {
      "2025-06-01": [3600, 600] as [number, number],
      "2026-11-30": [1800, 900] as [number, number], // last month
      "2026-12-07": [600, 0] as [number, number], // Monday this week
      "2026-12-10": [5400, 3600] as [number, number], // today
    },
    last: 0,
  };
  it("today, this week (from Monday), this month, this year and all time", () => {
    const t = summarize(s, at(10));
    expect(t.today).toEqual({ app: 5400, chart: 3600, days: 1 });
    expect(t.week).toEqual({ app: 6000, chart: 3600, days: 2 });
    expect(t.month).toEqual({ app: 6000, chart: 3600, days: 2 });
    expect(t.year).toEqual({ app: 7800, chart: 4500, days: 3 });
    expect(t.all.days).toBe(4);
    expect(t.since).toBe("2025-06-01");
    expect(t.last7.map((d) => d.key)).toEqual([
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });

  it("reads like a person would say it", () => {
    expect(formatDuration(0)).toBe("0 min");
    expect(formatDuration(45)).toBe("under 1 min");
    expect(formatDuration(45 * 60)).toBe("45 min");
    expect(formatDuration(2 * 3600 + 15 * 60)).toBe("2 h 15 min");
    expect(formatDuration(312 * 3600)).toBe("312 h");
  });
});
