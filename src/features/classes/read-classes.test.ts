import { describe, expect, it } from "vitest";
import { classProblems } from "./class-rules";
import { draftOf, emptyForm, formOf, readForm } from "./class-form";
import { readClasses } from "./read-classes";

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
      approveStudents: true,
      inviteDays: 30,
      codeMadeAt: 7,
    });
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
    });
    expect(c).toMatchObject({
      markets: ["EUR_USD"],
      lessons: { days: [1], time: "18:00" },
      approveStudents: true,
      maxStudents: 30,
      inviteDays: 30,
      language: "en",
      timeZone: ZONE,
    });
  });
  it("leaves out a class whose limit is damaged, rather than lifting the limit", () => {
    expect(read({ ...old, maxRiskPct: "1" })).toEqual([]);
  });
});

describe("the form", () => {
  const filled = { ...emptyForm(ZONE), name: " Gold ", mentorName: "Ama", balance: "2,500" };
  it("becomes a class that passes the checks, and comes back unchanged", () => {
    const draft = draftOf(filled);
    expect(classProblems(draft)).toEqual({});
    expect(draft).toMatchObject({ name: "Gold", startingBalance: 2500, maxRiskPct: null });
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
});
