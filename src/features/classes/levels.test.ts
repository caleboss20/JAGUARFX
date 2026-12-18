import { describe, expect, it } from "vitest";
import type { CheckedTrade } from "./class-rules";
import { levelAt, levelProblem, levelText, SUGGESTED_LEVELS, type Level } from "./levels";

const trade = (o: Partial<CheckedTrade> = {}) => ({ riskPct: 1, breaks: [], ...o }) as CheckedTrade;
const clean = trade();
const broken = trade({ breaks: ["risk"] });
const noStop = trade({ riskPct: null, breaks: ["noStop"] });
const times = (n: number, t: CheckedTrade) => Array.from({ length: n }, () => t);

const stops: Level = { name: "Stops", trades: 2, goal: "stop", inARow: false };
const rules: Level = { name: "Rules", trades: 2, goal: "rules", inARow: false };
const steady: Level = { name: "Steady", trades: 3, goal: "rules", inARow: true };

describe("moving up", () => {
  it("counts only the trades that meet the level's goal", () => {
    expect(levelAt([stops], [noStop, broken])).toEqual({ index: 0, done: 1 });
    expect(levelAt([rules], [broken, clean])).toEqual({ index: 0, done: 1 });
  });
  it("uses each trade once", () => {
    expect(levelAt([stops, rules], times(3, clean))).toEqual({ index: 1, done: 1 });
  });
  it("starts again after a miss only when it has to be in a row", () => {
    expect(levelAt([steady], [clean, clean, broken, clean])).toEqual({ index: 0, done: 1 });
    expect(levelAt([rules], [clean, broken, clean])).toEqual({ index: 1, done: 0 });
  });
  it("never takes a level away", () => {
    expect(levelAt([rules, steady], [clean, clean, ...times(9, broken)]).index).toBe(1);
  });
  it("ends after the last level, and copes with none", () => {
    expect(levelAt([rules], times(50, clean))).toEqual({ index: 1, done: 0 });
    expect(levelAt([], [clean])).toEqual({ index: 0, done: 0 });
  });
});

it("says what is wrong, and with which level", () => {
  expect(levelProblem(SUGGESTED_LEVELS)).toBeUndefined();
  expect(levelProblem([rules, { ...rules, name: "" }])).toContain("level 2");
  expect(levelProblem([{ ...rules, trades: 1.5 }])).toContain("Level 1");
  expect(levelProblem([{ ...rules, name: "go to evil.com" }])).toContain("web addresses");
});

it("reads as a sentence", () =>
  expect(levelText(steady)).toBe("3 trades that keep every rule, in a row"));
