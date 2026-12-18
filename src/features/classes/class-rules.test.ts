import { describe, expect, it } from "vitest";
import {
  ANY_MARKET,
  assignmentProblems,
  classMistakes,
  classProblems,
  classProgress,
  makeCode,
  progressOf,
  limitAdvice,
  limitFromText,
  inviteEndsAt,
  type Assignment,
  type ClassDraft,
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
  maxTradesPerDay: null,
  maxDailyLossPct: null,
  timeZone: "UTC",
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

describe("limits that count over a day", () => {
  const HOUR = 3_600_000;
  const noon = Date.parse("2026-12-18T12:00Z");
  const week = { ...task, createdAt: noon - 24 * HOUR, dueAt: noon + 96 * HOUR };
  const breaks = (a: Assignment, ...trades: StudentTrade[]) =>
    progressOf(student("A", ...trades), a, noon).trades.map((t) => t.breaks);
  const closed = (hours: number, o: Partial<StudentTrade> = {}) =>
    trade({ closedAt: noon + hours * HOUR, ...o });

  it("flags only the trades past the day's number, in the order they closed", () => {
    const a = { ...week, maxTradesPerDay: 2 };
    expect(breaks(a, closed(2), closed(0), closed(1), closed(24))).toEqual([
      ["tooMany"],
      [],
      [],
      [],
    ]);
  });
  it("uses the class's midnight", () => {
    const pair = [closed(10), closed(13)]; // 22:00 and 01:00 in UTC; the same day in New York
    expect(breaks({ ...week, maxTradesPerDay: 1 }, ...pair)).toEqual([[], []]);
    expect(breaks({ ...week, maxTradesPerDay: 1, timeZone: "America/New_York" }, ...pair)).toEqual([
      [],
      ["tooMany"],
    ]);
  });
  it("allows exactly the daily loss, counts wins back, and flags what goes past it", () => {
    const a = { ...week, maxDailyLossPct: 0.3 };
    const loss = { riskPct: 0.1, resultR: -1 };
    expect(breaks(a, closed(0, loss), closed(1, loss), closed(2, loss))).toEqual([[], [], []]);
    expect(
      breaks(a, closed(0, loss), closed(1, loss), closed(2, loss), closed(3, loss))[3],
    ).toEqual(["dayLoss"]);
    expect(
      breaks(a, closed(0, { riskPct: 0.2 }), closed(1, { riskPct: 0.4, resultR: -1 }))[1],
    ).toEqual([]);
  });
});

describe("forms", () => {
  const gold: ClassDraft = {
    name: "Gold",
    mentorName: "Ama",
    about: "",
    language: "en",
    markets: ["EUR_USD"],
    startingBalance: 10_000,
    maxRiskPct: 1,
    maxTradesPerDay: 3,
    maxDailyLossPct: 3,
    timeZone: "Africa/Accra",
    lessons: { days: [0], time: "18:00" },
    approveStudents: true,
    maxStudents: 30,
    inviteDays: 30,
  };
  it("accepts a sensible class", () => expect(classProblems(gold)).toEqual({}));
  it("names each thing wrong with a bad one", () => {
    const bad: ClassDraft = {
      ...gold,
      name: "",
      mentorName: "A".repeat(41),
      about: "Pay me at t.me/gold",
      language: "xx",
      markets: ["FAKE"],
      startingBalance: NaN,
      maxRiskPct: 0,
      maxTradesPerDay: 1.5,
      maxDailyLossPct: 101,
      timeZone: "Mars/Base",
      lessons: { days: [0], time: "" },
      maxStudents: 501,
      inviteDays: 9999,
    };
    // Every setting but the yes-or-no one, which can't be wrong.
    const checked = Object.keys(bad).filter((key) => key !== "approveStudents");
    expect(Object.keys(classProblems(bad)).sort()).toEqual(checked.sort());
  });
  it("reads an empty limit as no limit, and refuses nonsense", () => {
    expect(classProblems({ ...gold, maxRiskPct: limitFromText(" ") })).toEqual({});
    for (const text of ["abc", "0", "101"])
      expect(classProblems({ ...gold, maxRiskPct: limitFromText(text) }).maxRiskPct).toBeTruthy();
  });
  it("advises when one loss passes the daily limit", () => {
    expect(limitAdvice({ maxRiskPct: 5, maxDailyLossPct: 3 })).toContain("5%");
    expect(limitAdvice({ maxRiskPct: 3, maxDailyLossPct: 3 })).toBeNull();
    expect(limitAdvice({ maxRiskPct: null, maxDailyLossPct: 3 })).toBeNull();
  });
  it("refuses an assignment due in the past, or with an unreadable date", () => {
    expect(assignmentProblems(task, 150)).toEqual({});
    expect(assignmentProblems(task, 300).dueAt).toBeTruthy();
    expect(assignmentProblems({ ...task, dueAt: NaN }, 150).dueAt).toBeTruthy();
  });
});

it("ends a code after its days, or never", () => {
  expect(inviteEndsAt({ codeMadeAt: 5, inviteDays: 7 })).toBe(5 + 7 * 86_400_000);
  expect(inviteEndsAt({ codeMadeAt: 5, inviteDays: null })).toBeNull();
});

it("makes codes that are easy to read out", () => {
  expect(makeCode(new Uint8Array([0, 1, 2, 3, 255, 254, 100, 50]))).toMatch(
    /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/,
  );
});
