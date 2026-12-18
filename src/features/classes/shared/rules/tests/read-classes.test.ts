import { describe, expect, it } from "vitest";
import { classProblems } from "../class-rules";
import { draftOf, emptyForm, formOf, readForm } from "../../../mentor/class-form";
import { readClasses } from "../read-classes";
import { NO_RULES, rulesOf } from "../rules-form";

const ZONE = "Africa/Accra";
/** A class as it was saved before lessons, day limits and invite settings existed. */
const old = {
  id: "1",
  name: "Gold",
  code: "ABCD-EFGH",
  startingBalance: 2500,
  maxRiskPct: 1,
  createdAt: 7,
  assignments: [
    { id: "a", title: "T", symbol: "any", trades: 2, maxRiskPct: null, createdAt: 8, dueAt: 9 },
    { id: "b" },
  ],
};
const read = (...saved: unknown[]) => readClasses(JSON.stringify(saved), ZONE);

describe("saved classes", () => {
  it("reads damaged saves as empty", () => {
    for (const raw of ["", "{", "null", "5", '{"a":1}', "[null,3,{}]"])
      expect(readClasses(raw, ZONE)).toEqual([]);
  });
  it("keeps an old class, with safe settings for what it never had", () => {
    const [c] = read(old, { id: "2" });
    expect(c).toMatchObject({
      name: "Gold",
      startingBalance: 2500,
      timeZone: ZONE,
      maxTradesPerDay: null,
      needStop: false,
      hours: null,
      countBroken: true,
      approveStudents: true,
      inviteDays: 30,
      strategies: [],
      side: null,
    });
    // Its code was made in the browser and never worked, so it goes.
    expect(c).not.toHaveProperty("code");
    expect(c.assignments).toHaveLength(1);
    expect(c.assignments[0]).toMatchObject({ maxDailyLossPct: null, timeZone: ZONE });
  });
  it("replaces odd settings one by one, towards the safer choice", () => {
    const [c] = read({
      ...old,
      markets: ["EUR_USD", "FAKE", 5],
      lessons: { days: [1, 1, 9, "x"], time: "99:99" },
      approveStudents: "no",
      maxStudents: 1e9,
      inviteDays: 4000,
      language: "__proto__",
      timeZone: "Mars/Base",
      hours: [{ from: "1", to: "2", zone: 5 }, null],
      minReward: "2",
      side: "short",
      strategies: ["Breakout", 4, ""],
      questions: ["Why?", 5],
      levels: [{ name: "A", trades: 5, goal: "stop" }, { name: "B", trades: "x" }, null],
    });
    expect(c).toMatchObject({
      markets: ["EUR_USD"],
      lessons: { days: [1], time: "18:00" },
      approveStudents: true,
      maxStudents: 30,
      inviteDays: 30,
      language: "en",
      timeZone: ZONE,
      hours: null,
      minReward: null,
      side: null,
      strategies: ["Breakout"],
      questions: ["Why?"],
      levels: [
        { id: "level-1", name: "A", trades: 5, goal: "stop", inARow: false, task: "", rules: null },
      ],
    });
  });
  it("leaves out a class whose limit is damaged, rather than lifting the limit", () => {
    expect(read({ ...old, maxRiskPct: "1" })).toEqual([]);
  });
});

describe("the form", () => {
  const filled = {
    ...emptyForm(ZONE),
    name: " Gold ",
    mentorName: "Ama",
    balance: "2,500",
    questions: ["Why now?"],
    levels: [
      {
        id: "c",
        name: "Steady",
        trades: "10",
        goal: "rules" as const,
        inARow: true,
        task: "",
        rules: NO_RULES,
      },
      {
        id: "d",
        name: "Small risk",
        trades: "5",
        goal: "chosen" as const,
        inARow: false,
        task: "",
        rules: { ...NO_RULES, risk: { on: true, value: "1" }, stop: true },
      },
    ],
    rules: {
      ...NO_RULES,
      risk: { on: true, value: "0,5" },
      stop: true,
      hours: { on: true, sessions: ["london" as const], own: true, from: "22:00", to: "02:00" },
      // Its reward rule is off, so that choice waits in the form and isn't saved.
      strict: ["risk" as const, "reward" as const],
      countBroken: false,
    },
  };
  it("becomes a class that passes the checks, and comes back unchanged", () => {
    const draft = draftOf(filled);
    expect(classProblems(draft)).toEqual({});
    expect(draft).toMatchObject({
      name: "Gold",
      startingBalance: 2500,
      maxRiskPct: 0.5,
      needStop: true,
    });
    expect(draft.hours).toHaveLength(2);
    expect(draft.strict).toEqual(["risk"]);
    const [saved] = read({ ...old, ...draft });
    expect(draftOf(formOf(saved))).toEqual(draft);
  });
  it("asks only for the names and the balance", () => {
    expect(Object.keys(classProblems(draftOf(emptyForm(ZONE)))).sort()).toEqual([
      "mentorName",
      "name",
      "startingBalance",
    ]);
  });
  it("comes back as typed after a reload, whatever was saved", () => {
    expect(readForm(JSON.stringify(filled), ZONE)).toEqual(filled);
    for (const raw of ["", "{", "null", "5", "[]", '{"name":5,"markets":"x","lessons":7}'])
      expect(readForm(raw, ZONE)).toEqual(emptyForm(ZONE));
  });
  it("keeps a switched-off rule's value but doesn't apply it, and asks for an empty one", () => {
    const rules = { ...NO_RULES, risk: { on: false, value: "1" }, reward: { on: true, value: "" } };
    expect(rulesOf(rules, ZONE)).toMatchObject({ maxRiskPct: null, minReward: NaN });
    expect(classProblems(draftOf({ ...filled, rules })).minReward).toBeTruthy();
  });
});
