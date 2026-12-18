import { expect, it } from "vitest";
import { exampleClasses } from "../../example/example-class";
import { dayOrder, nthText } from "../day-order";
import { byDayOrder, performanceOf } from "../performance";

const at = (day: number, hour: number) => Date.UTC(2026, 11, day, hour);

it("starts again each day, on the class's clock", () => {
  const trades = [
    { id: "late", openedAt: at(16, 23) },
    { id: "second", openedAt: at(16, 12) },
    { id: "first", openedAt: at(16, 9) },
  ];
  const utc = dayOrder(trades, "UTC");
  expect(utc.get("first")).toEqual({ nth: 1, of: 3 });
  expect(utc.get("late")).toEqual({ nth: 3, of: 3 });
  // 23:00 in London is already the next morning in Tokyo.
  expect(dayOrder(trades, "Asia/Tokyo").get("late")).toEqual({ nth: 1, of: 1 });
});

it("names the place", () => {
  expect([1, 2, 3, 4, 11, 21].map(nthText)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "21st"]);
});

it("puts every trade in one pile, and a filter never renumbers them", () => {
  const now = at(18, 12);
  const groups = exampleClasses(now);
  const everything = { studentId: null, strategy: null, days: null };
  const all = performanceOf(groups, everything, now, "UTC");
  const piles = byDayOrder(groups, all.trades);
  expect(piles.reduce((n, p) => n + p.trades, 0)).toBe(all.all.trades);
  expect(piles.length).toBeGreaterThan(1);
  for (const { name } of all.strategies) {
    const some = performanceOf(groups, { ...everything, strategy: name }, now, "UTC");
    for (const pile of byDayOrder(groups, some.trades))
      expect(pile.trades).toBeLessThanOrEqual(piles.find((p) => p.name === pile.name)!.trades);
  }
});
