import { describe, expect, it } from "vitest";
import type { CheckedTrade } from "../class-rules";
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
} from "../levels";
import { NO_RULES, rulesOf } from "../rules-form";
import type { TradeRules } from "../trade-rules";

const trade = (o: Partial<CheckedTrade> = {}) => ({ riskPct: 1, breaks: [], ...o }) as CheckedTrade;
const clean = trade();
const broken = trade({ breaks: ["risk"] });
const noStop = trade({ riskPct: null, breaks: ["noStop"] });
const times = (n: number, t: CheckedTrade) => Array.from({ length: n }, () => t);

const stops: Level = {
  id: "a",
  task: "",
  rules: null,
  name: "Stops",
  trades: 2,
  goal: "stop",
  inARow: false,
};
const rules: Level = {
  id: "b",
  task: "",
  rules: null,
  name: "Rules",
  trades: 2,
  goal: "rules",
  inARow: false,
};
const steady: Level = {
  id: "c",
  task: "",
  rules: null,
  name: "Steady",
  trades: 3,
  goal: "rules",
  inARow: true,
};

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
    expect(levelOf(levelFormOf(explain), "UTC")).toEqual(explain);
  });
});

describe("a level with its own rules", () => {
  const free = rulesOf(NO_RULES, "UTC");
  const chosen = (own: Partial<TradeRules>, o: Partial<Level> = {}): Level => ({
    ...rules,
    id: "d",
    goal: "chosen",
    rules: { ...free, ...own },
    ...o,
  });
  const HOUR = 3_600_000;
  const at = (hour: number, o: Partial<CheckedTrade> = {}) =>
    trade({ reward: 2, resultPct: 1, openedAt: hour * HOUR, closedAt: hour * HOUR, ...o });

  it("judges trades by its rules, not by the assignment's", () => {
    const small = chosen({ maxRiskPct: 1, needStop: true });
    const allowedElsewhere = at(1, { riskPct: 3, breaks: [] });
    const brokeElsewhere = at(2, { riskPct: 1, breaks: ["hours"] });
    expect(levelAt([small], [allowedElsewhere, brokeElsewhere])).toEqual({ index: 0, done: 1 });
    expect(levelAt([small], [at(1, { riskPct: null })])).toEqual({ index: 0, done: 0 });
  });
  it("gives each level its own rules in turn", () => {
    const path = [chosen({ maxRiskPct: 1 }), chosen({ minReward: 2 }, { id: "e", inARow: true })];
    const poor = at(4, { reward: 1 });
    expect(levelAt(path, [at(1), at(2), at(3), poor, at(5)])).toEqual({ index: 1, done: 1 });
  });
  it("counts the whole day for a daily limit, also what came before the level", () => {
    const calm = chosen({ maxTradesPerDay: 2 }, { trades: 5 });
    const placed = { studentId: "s", to: "d", at: 2.5 * HOUR };
    expect(levelAt([calm], [at(1), at(2), at(3), at(25)], placed)).toEqual({ index: 0, done: 1 });
  });
  it("says what it asks for", () => {
    const l = chosen({ maxRiskPct: 1, needStop: true }, { trades: 10, inARow: true });
    expect(levelText(l)).toBe(
      "10 trades in a row: up to 1% risk a trade, a stop loss on every trade",
    );
  });
  it("needs at least one rule, with numbers that make sense", () => {
    expect(levelProblem([chosen({ needStop: true })])).toBeUndefined();
    expect(levelProblem([chosen({})])).toContain("at least one rule for level 1");
    expect(levelProblem([chosen({ maxRiskPct: NaN })])).toContain("rules of level 1");
  });
  it("comes back from the form and from saving unchanged", () => {
    const l = chosen({ maxRiskPct: 1, hours: [{ from: "22:00", to: "02:00", zone: "UTC" }] });
    expect(levelOf(levelFormOf(l), "UTC")).toEqual(l);
    expect(readLevels(JSON.parse(JSON.stringify([l])), "UTC")).toEqual([l]);
  });
  it("is left out when a rule is damaged, so nobody moves up by mistake", () => {
    const odd = (own: object) => readLevels([{ ...chosen({ needStop: true }), ...own }], "UTC");
    expect(odd({ rules: { ...free, needStop: true, maxRiskPct: "1" } })).toEqual([]);
    expect(odd({ rules: { ...free, needStop: true, hours: [{ from: "x" }] } })).toEqual([]);
    expect(odd({ rules: null })).toEqual([]);
    expect(odd({ rules: free })).toEqual([]);
  });
});

describe("reading what was saved", () => {
  it("gives levels saved without an id the same one every time, never twice", () => {
    const old = [
      { ...rules, id: undefined },
      { ...rules, id: "level-1" },
      { ...rules, id: "z" },
    ];
    expect(readLevels(old, "UTC").map((l) => l.id)).toEqual(["level-1", "level-1-again", "z"]);
  });
  it("leaves out an own goal with no words, and moves that make no sense", () => {
    expect(readLevels([{ ...rules, goal: "own", task: "" }], "UTC")).toEqual([]);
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
