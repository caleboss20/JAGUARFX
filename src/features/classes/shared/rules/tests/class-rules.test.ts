import { describe, expect, it } from "vitest";
import {
  ANY_MARKET,
  assignmentProblems,
  classMistakes,
  classProblems,
  classProgress,
  progressOf,
  inviteEndsAt,
  standingText,
  type Assignment,
  type ClassDraft,
  type Student,
} from "../class-rules";

import type { StudentTrade, TradeRules } from "../trade-rules";

/** Every rule off. */
const FREE: TradeRules = {
  maxRiskPct: null,
  maxDailyLossPct: null,
  maxTradesPerDay: null,
  needStop: false,
  minReward: null,
  orderTypes: null,
  hours: null,
  side: null,
  strict: [],
  countBroken: true,
  timeZone: "UTC",
};
const task: Assignment = {
  ...FREE,
  id: "a",
  title: "London open",
  symbol: "EUR_USD",
  trades: 2,
  maxRiskPct: 1,
  createdAt: 100,
  startsAt: 100,
  questions: [],
  chart: null,
  dueAt: 200,
};
const trade = (o: Partial<StudentTrade> = {}): StudentTrade => ({
  id: "t",
  symbol: "EUR_USD",
  side: "buy",
  strategy: null,
  riskPct: 1,
  reward: 2,
  resultPct: 1,
  openedAt: 140,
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

it("lets the mentor decide whether a trade that broke a rule counts", () => {
  const s = student("A", trade(), trade({ riskPct: 5 }), trade());
  expect(progressOf(s, task, 160).counted).toBe(3);
  expect(progressOf(s, { ...task, countBroken: false }, 160).counted).toBe(2);
  // One they had to follow never counts, whatever the mentor chose for marked trades.
  expect(progressOf(s, { ...task, strict: ["risk"] }, 160).counted).toBe(2);
});

describe("forms", () => {
  const gold: ClassDraft = {
    ...FREE,
    strategies: [],
    questions: [],
    levels: [],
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
      minReward: 0,
      hours: [],
      strategies: ["x"],
      questions: ["Why?"],
      levels: [
        { id: "a", task: "", rules: null, name: "A", trades: 0, goal: "stop", inARow: false },
      ],
      timeZone: "Mars/Base",
      lessons: { days: [0], time: "" },
      maxStudents: 501,
      inviteDays: 9999,
    };
    // The yes-or-no settings and the choices can't be wrong.
    const yesNo = ["approveStudents", "needStop", "countBroken", "side", "orderTypes", "strict"];
    const checked = Object.keys(bad).filter((key) => !yesNo.includes(key));
    expect(Object.keys(classProblems(bad)).sort()).toEqual(checked.sort());
  });
  it("refuses an assignment due in the past, or with an unreadable date", () => {
    const draft = { ...task, startsAt: 150 };
    expect(assignmentProblems(draft, 150)).toEqual({});
    expect(assignmentProblems(draft, 300).dueAt).toBeTruthy();
    expect(assignmentProblems({ ...draft, dueAt: NaN }, 150).dueAt).toBeTruthy();
  });
  it("can be prepared ahead, but can't start in the past or after it ends", () => {
    expect(assignmentProblems({ ...task, startsAt: 180 }, 150)).toEqual({});
    expect(assignmentProblems({ ...task, startsAt: 140 }, 150).startsAt).toBeTruthy();
    expect(assignmentProblems({ ...task, startsAt: 250 }, 150).dueAt).toBeTruthy();
  });
});

it("ends a code after its days, or never", () => {
  expect(inviteEndsAt(5, 7)).toBe(5 + 7 * 86_400_000);
  expect(inviteEndsAt(5, null)).toBeNull();
});

it("says In progress, not Not started, for a student whose first trade is still open", () => {
  const student = { id: "a", name: "Ama", trades: [] };
  expect(standingText({ standing: "idle", student })).toBe("Not started");
  const open = [{}] as unknown as Student["open"];
  expect(standingText({ standing: "idle", student: { ...student, open } })).toBe("In progress");
  expect(standingText({ standing: "look", student: { ...student, open } })).toBe("Broke a rule");
});
