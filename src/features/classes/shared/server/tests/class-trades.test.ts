import { describe, expect, it } from "vitest";
import { progressOf, type Assignment, type MentorClass } from "../../rules/class-rules";
import {
  askFrom,
  emptyBook,
  moveOf,
  movesToSend,
  putRows,
  readTasks,
  settingsOfTask,
  studentsOf,
  tasksToSend,
} from "../class-trades";
import { exampleClasses } from "../../example/example-class";
import type { Member } from "../joining";
import { performanceOf } from "../../results/performance";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18, 12);
const [{ cls }] = exampleClasses(NOW);
const task = cls.assignments.find((a) => !a.chart)!;
const chartTask = cls.assignments.find((a) => a.chart)!;

const member = (more: Partial<Member> = {}): Member => ({
  classId: cls.id,
  id: "ama",
  name: "Ama",
  status: "in",
  askedAt: NOW,
  placed: null,
  ...more,
});

/** A finished trade as the database hands it over. */
const row = (more: Record<string, unknown> = {}) => ({
  id: "t1",
  student: "ama",
  task_id: task.id,
  symbol: task.symbol,
  side: "buy",
  strategy: null,
  risk_pct: 0.5000000002,
  reward: 2.0000001,
  result_pct: 1.0000004,
  opened_at: new Date(task.startsAt + 60_000).toISOString(),
  closed_at: new Date(task.startsAt + 120_000).toISOString(),
  replies: ["Because"],
  standing: "proven",
  changed_at: "2026-12-18T11:00:00.123456+00:00",
  ...more,
});
const bookOf = (...rows: unknown[]) => {
  const book = emptyBook();
  book.from = putRows(book, rows);
  return book;
};

describe("assignments", () => {
  it("come back from the database as they were sent", () => {
    const back = readTasks(
      [
        {
          id: task.id,
          settings: JSON.parse(JSON.stringify(settingsOfTask(task))),
          made_at: new Date(task.createdAt).toISOString(),
        },
      ],
      "UTC",
    );
    expect(back).toEqual([task]);
  });

  it("say nothing about order types unless there is a rule, as before it existed", () => {
    expect("orderTypes" in settingsOfTask({ ...task, orderTypes: null })).toBe(false);
    expect(settingsOfTask({ ...task, orderTypes: ["limit"] }).orderTypes).toEqual(["limit"]);
  });

  it("leaves out an odd one, and keeps the rest", () => {
    const good = { id: task.id, settings: settingsOfTask(task), made_at: "2026-12-01T00:00:00Z" };
    expect(readTasks([null, { id: 5 }, { id: "x", settings: {} }, good], "UTC")).toHaveLength(1);
    expect(readTasks("nonsense", "UTC")).toEqual([]);
  });

  it("sends what is missing, never a past chart", () => {
    expect(tasksToSend([task, chartTask], [], NOW)).toEqual({ add: [task], cancel: [] });
    expect(tasksToSend([task], [task], NOW)).toEqual({ add: [], cancel: [] });
  });

  it("takes back one that was cancelled, but never one that started", () => {
    const coming: Assignment = { ...task, id: "coming", startsAt: NOW + DAY };
    const started: Assignment = { ...task, id: "started", startsAt: NOW - DAY };
    expect(tasksToSend([], [coming, started], NOW).cancel).toEqual([coming]);
  });
});

describe("trades", () => {
  it("are rounded to what people can read, so 1.0000000002% is 1%", () => {
    const trade = bookOf(row()).trades.get("t1")?.trade;
    expect(trade).toMatchObject({ riskPct: 0.5, reward: 2, resultPct: 1, record: "proven" });
  });

  it("know how they opened, and never guess it", () => {
    const typeOf = (order_type?: unknown) =>
      bookOf(row({ order_type })).trades.get("t1")?.trade?.orderType;
    expect(typeOf("limit")).toBe("limit");
    for (const odd of [undefined, null, "fast", 7]) expect(typeOf(odd)).toBeUndefined();
  });

  it("skips a damaged row and keeps the others", () => {
    const book = bookOf(
      null,
      row({ id: "bad", side: "up" }),
      row({ id: "nan", result_pct: "x" }),
      row(),
    );
    expect([...book.trades.keys()]).toEqual(["t1"]);
  });

  it("shows a trade once it has closed", () => {
    const book = bookOf(row({ closed_at: null, result_pct: null }));
    expect(studentsOf(cls.id, [member()], [...book.trades.values()])[0].trades).toEqual([]);
    putRows(book, [row()]);
    expect(studentsOf(cls.id, [member()], [...book.trades.values()])[0].trades).toHaveLength(1);
  });

  it("only go to students who are in this class", () => {
    const trades = [...bookOf(row(), row({ id: "t2", student: "someone else" })).trades.values()];
    const members = [
      member(),
      member({ id: "kofi", status: "waiting" }),
      member({ id: "esi", classId: "other" }),
    ];
    const students = studentsOf(cls.id, members, trades);
    expect(students.map((s) => [s.id, s.trades.length])).toEqual([["ama", 1]]);
  });

  it("never count when Jaguar's own record says something else", () => {
    const [ama] = studentsOf(
      cls.id,
      [member()],
      [...bookOf(row({ standing: "wrong" })).trades.values()],
    );
    const p = progressOf(ama, { ...task, countBroken: true }, NOW);
    expect(p.trades[0].breaks).toContain("record");
    expect(p.counted).toBe(0);
  });

  it("belong to the assignment they were made for, also when two overlap", () => {
    const other: Assignment = { ...task, id: "other" };
    const [ama] = studentsOf(cls.id, [member()], [...bookOf(row()).trades.values()]);
    expect(progressOf(ama, task, NOW).trades).toHaveLength(1);
    expect(progressOf(ama, other, NOW).trades).toHaveLength(0);
    const both: MentorClass = { ...cls, assignments: [other, task] };
    const everything = { studentId: null, strategy: null, days: null };
    const p = performanceOf([{ cls: both, students: [ama] }], everything, NOW, "UTC");
    expect(p.trades.map((t) => t.task.id)).toEqual([task.id]);
  });
});

describe("asking only for what changed", () => {
  it("starts with everything, then goes on after the last row, in its own digits", () => {
    expect(askFrom(emptyBook(), NOW)).toEqual({ from: null, again: true });
    const book = { ...bookOf(row()), recheckedAt: NOW - 1000 };
    expect(askFrom(book, NOW)).toEqual({
      from: { since: "2026-12-18T11:00:00.123456+00:00", afterId: "t1" },
      again: false,
    });
  });

  it("asks for the last day again now and then, because verdicts come later", () => {
    const book = bookOf(row());
    expect(askFrom(book, NOW)).toEqual({
      from: { since: new Date(NOW - DAY).toISOString(), afterId: null },
      again: true,
    });
  });

  it("keeps its place when the last change is older than a day", () => {
    const book = bookOf(row({ changed_at: "2026-12-10T11:00:00Z" }));
    expect(askFrom(book, NOW).from).toEqual({ since: "2026-12-10T11:00:00Z", afterId: "t1" });
  });
});

it("keeps the prices to draw a trade with, and never a damaged one", () => {
  const pricesOf = (change: Record<string, unknown>) =>
    [...bookOf(row(change)).trades.values()][0].trade?.prices;
  const good = { entry: 1.1, stop: 1.09, target: 1.12, exit: 1.12 };
  expect(pricesOf(good)).toEqual(good);
  expect(pricesOf({ ...good, stop: null, target: -1, exit: "x" })).toEqual({
    entry: 1.1,
    stop: null,
    target: null,
    exit: null,
  });
  expect(pricesOf({ ...good, entry: 0 })).toBeUndefined();
});

describe("a trade that is still running", () => {
  const running = row({ closed_at: null, result_pct: null, standing: "checking" });

  it("reaches the mentor with its risk, apart from the finished ones", () => {
    const [ama] = studentsOf(cls.id, [member()], [...bookOf(running).trades.values()]);
    expect(ama.trades).toEqual([]);
    expect(ama.open).toMatchObject([{ id: "t1", taskId: task.id, riskPct: 0.5, reward: 2 }]);
  });

  it("moves to the finished ones when it closes", () => {
    const [ama] = studentsOf(cls.id, [member()], [...bookOf(running, row()).trades.values()]);
    expect(ama.open).toEqual([]);
    expect(ama.trades).toHaveLength(1);
  });
});

describe("levels given by hand", () => {
  const to = cls.levels[1].id;
  const withMoves = (...moves: MentorClass["moves"]) => ({ ...cls, moves });

  it("go to the database once", () => {
    const move = { studentId: "ama", to, at: NOW };
    expect(movesToSend(withMoves(move), [member()])).toEqual([{ student: "ama", move }]);
    // The database may have moved the moment back a little, to its own clock.
    const placed = { to, at: NOW - 60_000 };
    expect(movesToSend(withMoves(move), [member({ placed })])).toEqual([]);
  });

  it("are taken back there too", () => {
    const placed = { to, at: NOW };
    expect(movesToSend(withMoves(), [member({ placed })])).toEqual([
      { student: "ama", move: undefined },
    ]);
  });

  it("reach the student, unless that level is gone", () => {
    expect(moveOf(cls.levels, "me", { to, at: NOW })).toEqual([{ studentId: "me", to, at: NOW }]);
    expect(moveOf(cls.levels, "me", { to: null, at: NOW })).toHaveLength(1);
    expect(moveOf(cls.levels, "me", { to: "removed", at: NOW })).toEqual([]);
    expect(moveOf(cls.levels, "me", null)).toEqual([]);
  });
});
