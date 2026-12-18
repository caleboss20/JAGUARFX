import { describe, expect, it } from "vitest";
import type { MentorClass, Student } from "../../shared/rules/class-rules";
import { exampleClasses } from "../../shared/example/example-class";
import { settingsOf } from "../../shared/server/joining";
import { classOfJoined, greeting, headlineOf, studentTask } from "../student-view";

const NOW = Date.UTC(2026, 11, 18, 12);
const [london] = exampleClasses(NOW);
/** The example's live assignment, without the past chart beside it. */
const cls = { ...london.cls, assignments: london.cls.assignments.filter((a) => !a.chart) };
const nobody: Student = { id: "n", name: "New", trades: [] };
const title = (c: MentorClass, me: Student) =>
  headlineOf(studentTask(c, me, NOW), false, NOW).title;

describe("what a student reads first", () => {
  it("counts down the trades that are left", () => {
    expect(title(cls, nobody)).toBe(`${cls.assignments[0].trades} trades to go`);
    const one = { ...cls, assignments: [{ ...cls.assignments[0], trades: 1 }] };
    expect(title(one, nobody)).toBe("1 trade to go");
  });
  it("agrees with the mentor's count for every example student", () => {
    for (const me of london.students) {
      const { task, progress } = studentTask(cls, me, NOW)!;
      const left = task.trades - progress.counted;
      const words = `${left} ${left === 1 ? "trade" : "trades"} to go`;
      expect(title(cls, me)).toBe(left <= 0 ? "All done" : words);
    }
  });
  it("says when time ran out", () => {
    const late = { ...cls, assignments: [{ ...cls.assignments[0], dueAt: NOW - 1 }] };
    expect(title(late, nobody)).toBe("Time ran out");
  });
  it("says so while they wait, and when there is no assignment", () => {
    expect(headlineOf(null, true, NOW).title).toBe("Almost in");
    expect(title({ ...cls, assignments: [] }, nobody)).toBe("You're in");
  });
  it("greets by the clock", () => {
    const at = (hour: number) => greeting(new Date(2026, 11, 18, hour).getTime());
    expect([at(8), at(12), at(19)]).toEqual(["Good morning", "Good afternoon", "Good evening"]);
  });
});

it("shows a joined class without inventing assignments", () => {
  const placed = { to: cls.levels[1].id, at: NOW };
  const joined = classOfJoined(
    { id: "c", settings: settingsOf(cls), tasks: cls.assignments, placed },
    "me",
  );
  expect(joined).toMatchObject({
    id: "c",
    name: cls.name,
    assignments: cls.assignments,
    moves: [{ studentId: "me", ...placed }],
  });
});
