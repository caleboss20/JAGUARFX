import { describe, expect, it } from "vitest";
import type { CheckedTrade } from "./class-rules";
import {
  levelAt,
  levelFormOf,
  levelOf,
  levelProblem,
  levelText,
  readLevels,
  readMoves,
  standingMove,
  SUGGESTED_LEVELS,
  undoMove,
  type Level,
} from "./levels";

const trade = (o: Partial<CheckedTrade> = {}) => ({ riskPct: 1, breaks: [], ...o }) as CheckedTrade;
const clean = trade();
const broken = trade({ breaks: ["risk"] });
const noStop = trade({ riskPct: null, breaks: ["noStop"] });
const times = (n: number, t: CheckedTrade) => Array.from({ length: n }, () => t);

const stops: Level = { id: "a", task: "", name: "Stops", trades: 2, goal: "stop", inARow: false };
const rules: Level = { id: "b", task: "", name: "Rules", trades: 2, goal: "rules", inARow: false };
const steady: Level = { id: "c", task: "", name: "Steady", trades: 3, goal: "rules", inARow: true };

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

describe("the mentor's own say", () => {
  const explain: Level = { ...rules, id: "x", trades: 0, goal: "own", task: "Explain a pullback" };
  const after = (n: number) => times(n, { ...clean, closedAt: 20 });
  const before = (n: number) => times(n, { ...clean, closedAt: 5 });
  const to = (id: string | null, at = 10) => ({ studentId: "s", to: id, at });

  it("no number of trades finishes a goal the mentor wrote", () => {
    expect(levelAt([explain, rules], after(50))).toEqual({ index: 0, done: 0 });
    expect(levelText(explain)).toBe("Explain a pullback");
  });
  it("starts counting where the mentor put them, with later trades only", () => {
    expect(levelAt([explain, rules], [...before(5), ...after(1)], to("b"))).toEqual({
      index: 1,
      done: 1,
    });
    expect(levelAt([stops, rules], before(9), to("a"))).toEqual({ index: 0, done: 0 });
    expect(levelAt([stops, rules], [], to(null))).toEqual({ index: 2, done: 0 });
  });
  it("listens to the newest move, for that student, to a level that still exists", () => {
    const moves = [to("a", 1), to("b", 2), to("gone", 3), { ...to("a", 4), studentId: "other" }];
    expect(standingMove([stops, rules], moves, "s")).toEqual(to("b", 2));
    expect(standingMove([stops], moves, "nobody")).toBeUndefined();
  });
  it("takes back one move at a time, and only that student's", () => {
    const other = { ...to("a", 4), studentId: "other" };
    expect(undoMove([to("a", 1), to("b", 2), other], "s")).toEqual([to("a", 1), other]);
    expect(undoMove([other], "s")).toEqual([other]);
  });
  it("needs words, without web addresses", () => {
    expect(levelProblem([explain])).toBeUndefined();
    expect(levelProblem([{ ...explain, task: "" }])).toContain("level 1");
    expect(levelProblem([{ ...explain, task: "join evil.com" }])).toContain("web addresses");
    expect(levelOf(levelFormOf(explain))).toEqual(explain);
  });
});

describe("reading what was saved", () => {
  it("gives levels saved without an id the same one every time, never twice", () => {
    const old = [
      { ...rules, id: undefined },
      { ...rules, id: "level-1" },
      { ...rules, id: "z" },
    ];
    expect(readLevels(old).map((l) => l.id)).toEqual(["level-1", "level-1-again", "z"]);
  });
  it("leaves out an own goal with no words, and moves that make no sense", () => {
    expect(readLevels([{ ...rules, goal: "own", task: "" }])).toEqual([]);
    const good = { studentId: "s", to: null, at: 1 };
    expect(readMoves([good, { studentId: 3, to: "a", at: 1 }, { ...good, at: "x" }, null])).toEqual(
      [good],
    );
    expect(readMoves("broken")).toEqual([]);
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
