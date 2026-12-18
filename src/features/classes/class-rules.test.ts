import { describe, expect, it } from "vitest";
import {
  ANY_MARKET,
  assignmentProblems,
  classMistakes,
  classProblems,
  classProgress,
  makeCode,
  progressOf,
  readClasses,
  riskFromText,
  type Assignment,
  type Student,
  type StudentTrade,
} from "./class-rules";

const task: Assignment = {
  id: "a",
  title: "London open",
  symbol: "EUR_USD",
  trades: 2,
  maxRiskPct: 1,
  createdAt: 100,
  dueAt: 200,
};
const trade = (o: Partial<StudentTrade> = {}): StudentTrade => ({
  id: "t",
  symbol: "EUR_USD",
  side: "buy",
  riskPct: 1,
  resultR: 1,
  closedAt: 150,
  ...o,
});
const student = (name: string, ...trades: StudentTrade[]): Student => ({ id: name, name, trades });
const standing = (s: Student, now = 160, a = task) => progressOf(s, a, now).standing;

describe("a student against an assignment", () => {
  it("goes from not started to finished", () => {
    expect(standing(student("A"))).toBe("idle");
    expect(standing(student("A", trade()))).toBe("going");
    expect(standing(student("A", trade(), trade()))).toBe("done");
  });
  it("runs out of time", () => expect(standing(student("A", trade()), 201)).toBe("missed"));
  it("allows exactly the limit and flags anything over it", () => {
    expect(progressOf(student("A", trade({ riskPct: 1 })), task, 160).trades[0].breaks).toEqual([]);
    expect(standing(student("A", trade(), trade({ riskPct: 1.5 })))).toBe("look");
  });
  it("flags no risk at all when the mentor sets no limit", () => {
    const free = { ...task, maxRiskPct: null };
    expect(standing(student("A", trade({ riskPct: 50 })), 160, free)).toBe("going");
  });
  it("flags another market and doesn't count it", () => {
    const p = progressOf(student("A", trade({ symbol: "BTCUSDT" })), task, 160);
    expect([p.counted, p.standing]).toEqual([0, "look"]);
    expect(
      standing(student("A", trade({ symbol: "BTCUSDT" })), 160, { ...task, symbol: ANY_MARKET }),
    ).toBe("going");
  });
  it("ignores trades from before it was set or after it was due", () => {
    const s = student("A", trade({ closedAt: 99, riskPct: 9 }), trade({ closedAt: 201 }));
    expect(progressOf(s, task, 160)).toMatchObject({ counted: 0, trades: [], standing: "idle" });
  });
});

it("puts the students who need the mentor first, and counts mistakes by student", () => {
  const list = classProgress(
    [
      student("Done", trade(), trade()),
      student("Once", trade({ riskPct: 2 })),
      student("Risky", trade({ riskPct: 2 }), trade({ riskPct: 3 })),
      student("New"),
    ],
    task,
    160,
  );
  expect(list.map((p) => p.student.name)).toEqual(["Risky", "Once", "New", "Done"]);
  expect(classMistakes(list)).toEqual([{ kind: "risk", students: 2 }]);
});

describe("forms", () => {
  it("accepts a sensible class and names what's wrong with a bad one", () => {
    expect(classProblems({ name: "Gold", startingBalance: 10_000, maxRiskPct: 1 })).toEqual({});
    expect(
      Object.keys(classProblems({ name: " ", startingBalance: NaN, maxRiskPct: 0 })),
    ).toHaveLength(3);
  });
  it("reads an empty risk box as no limit, and refuses nonsense", () => {
    const draft = { name: "Gold", startingBalance: 2_500 };
    expect(classProblems({ ...draft, maxRiskPct: riskFromText(" ") })).toEqual({});
    for (const text of ["abc", "0", "101"])
      expect(classProblems({ ...draft, maxRiskPct: riskFromText(text) }).maxRiskPct).toBeTruthy();
  });
  it("refuses an assignment due in the past, or with an unreadable date", () => {
    expect(assignmentProblems(task, 150)).toEqual({});
    expect(assignmentProblems(task, 300).dueAt).toBeTruthy();
    expect(assignmentProblems({ ...task, dueAt: NaN }, 150).dueAt).toBeTruthy();
  });
});

it("makes codes that are easy to read out", () => {
  expect(makeCode(new Uint8Array([0, 1, 2, 3, 255, 254, 100, 50]))).toMatch(
    /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/,
  );
});

it("reads damaged saves as empty, and keeps the good classes", () => {
  const good = {
    id: "1",
    name: "Gold",
    code: "X",
    startingBalance: 1,
    maxRiskPct: 1,
    createdAt: 1,
  };
  for (const raw of ["", "{", "null", "5", '{"a":1}', "[null,3,{}]"])
    expect(readClasses(raw)).toEqual([]);
  expect(readClasses(JSON.stringify([good, { id: "2" }]))).toEqual([{ ...good, assignments: [] }]);
  const free = { ...good, maxRiskPct: null, assignments: [] };
  expect(readClasses(JSON.stringify([free]))).toEqual([free]);
});
