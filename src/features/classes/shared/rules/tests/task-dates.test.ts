import { describe, expect, it } from "vitest";
import { currentTask, everyWeek, fitsInWeek, newestFirst, startingOn } from "../task-dates";
import type { Assignment } from "../class-rules";
import { dateIn, endOfDay, momentIn } from "../class-time";
import { isInLibrary, readLibrary, templateOf } from "../../../mentor/task-library";
import { exampleClasses } from "../../example/example-class";

const ZONE = "Europe/London";
const [{ cls }] = exampleClasses(Date.parse("2026-12-18T12:00Z"));
const task = (first: string, last: string): Assignment => ({
  ...cls.assignments[0],
  timeZone: ZONE,
  startsAt: momentIn(first, "00:00", ZONE),
  dueAt: endOfDay(last, ZONE),
});
const days = (t: Assignment) => [dateIn(t.startsAt, ZONE), dateIn(t.dueAt, ZONE)];

it("never shows one that hasn't started as the current one", () => {
  const ahead = task("2026-12-21", "2026-12-25");
  const open = task("2026-12-14", "2026-12-20");
  const assignments = newestFirst([open, ahead]);
  const now = Date.parse("2026-12-18T12:00Z");
  expect(currentTask({ assignments }, now)).toBe(open);
  expect(currentTask({ assignments: [ahead] }, now)).toBeUndefined();
});

describe("the same one every week", () => {
  it("keeps the days of the week, over a clock change too", () => {
    const weeks = everyWeek(task("2027-03-22", "2027-03-26"), 3); // clocks change on 28 March
    expect(weeks.map(days)).toEqual([
      ["2027-03-22", "2027-03-26"],
      ["2027-03-29", "2027-04-02"],
      ["2027-04-05", "2027-04-09"],
    ]);
  });
  it("fits when it ends before its next copy starts", () => {
    expect(fitsInWeek(task("2026-12-21", "2026-12-27"))).toBe(true);
    expect(fitsInWeek(task("2026-12-21", "2026-12-28"))).toBe(false);
  });
});

it("moves a class's assignments to a new first day with the same gaps", () => {
  const old = [task("2026-12-14", "2026-12-18"), task("2026-12-01", "2026-12-05")];
  expect(startingOn(old, "2027-01-04").map(days)).toEqual([
    ["2027-01-17", "2027-01-21"],
    ["2027-01-04", "2027-01-08"],
  ]);
  expect(startingOn([], "2027-01-04")).toEqual([]);
});

describe("the library", () => {
  it("keeps an assignment without its dates, charts included, and knows it is there", () => {
    for (const saved of cls.assignments.slice(0, 2)) {
      const raw = JSON.stringify([templateOf(saved, "x", 5)]);
      const library = readLibrary(raw, ZONE);
      expect(library[0]).toMatchObject({ id: "x", title: saved.title, savedAt: 5 });
      expect(library[0]).not.toHaveProperty("dueAt");
      expect(isInLibrary(library, saved)).toBe(true);
      expect(isInLibrary(library, { ...saved, maxRiskPct: 7 })).toBe(false);
    }
  });
  it("leaves out what it can't read", () => {
    const damaged = { ...templateOf(cls.assignments[0], "x", 5), chart: { candles: 5 } };
    for (const raw of ["", "{", "[null, 5]", JSON.stringify([damaged])])
      expect(readLibrary(raw, ZONE)).toEqual([]);
  });
});
