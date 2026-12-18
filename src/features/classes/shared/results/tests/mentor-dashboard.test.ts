import { expect, it } from "vitest";
import { exampleClasses } from "../../example/example-class";
import { dashboardOf } from "../mentor-dashboard";

const now = Date.parse("2026-12-18T12:00Z");

it("adds up every class, and puts the student with the most mistakes first", () => {
  const d = dashboardOf(exampleClasses(now), now, "UTC");
  expect(d.groups).toHaveLength(2);
  expect(d.students).toBe(11);
  expect(d.needs[0].progress.student.name).toBe("Kwame Boateng");
  expect(d.needs.every((x) => x.progress.trades.some((t) => t.breaks.length))).toBe(true);
});

it("counts every trade of the week once, on the day it closed", () => {
  const d = dashboardOf(exampleClasses(now), now, "UTC");
  expect(d.days.map((x) => x.date)).toEqual([
    "2026-12-12",
    "2026-12-13",
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
  ]);
  expect(d.days.reduce((n, x) => n + x.clean + x.broken, 0)).toBe(d.trades);
  expect(d.days.reduce((n, x) => n + x.clean, 0)).toBe(d.clean);
});

it("stands at nothing for a class with no assignment and nobody in it", () => {
  const [{ cls }] = exampleClasses(now);
  const d = dashboardOf([{ cls: { ...cls, assignments: [] }, students: [] }], now, "UTC");
  expect(d).toMatchObject({ students: 0, trades: 0, needs: [], worst: undefined });
});

it("keeps the example's trades on weekdays and inside the week, whatever today is", () => {
  for (let day = 0; day < 7; day++) {
    const today = now + day * 86_400_000;
    const d = dashboardOf(exampleClasses(today), today, "UTC");
    expect(d.days.reduce((n, x) => n + x.clean + x.broken, 0)).toBe(d.trades);
    for (const x of d.days)
      if ([0, 6].includes(new Date(x.date).getUTCDay())) expect(x.clean + x.broken).toBe(0);
  }
});
