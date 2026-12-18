/**
 * Levels: the path a mentor lays out. Students move up by discipline, never by
 * profit: each level asks for a number of trades that had a stop loss, or kept
 * every rule, if the mentor wants in a row. A level can have rules of its own,
 * which Jaguar checks against each trade whatever the assignment asked. It can
 * also have a goal the mentor writes and ticks off, and the mentor can put any student on any level.
 * No screen here; see levels-*.tsx and level-move.tsx.
 */
import { asList, asRecord } from "@/lib/stored";
import type { CheckedTrade } from "./class-rules";
import { cleanText, hasLink, typedNumber } from "./class-text";
import {
  NO_RULES,
  readRules,
  readRulesForm,
  rulesFormOf,
  rulesOf,
  type RulesForm,
} from "./rules-form";
import { ruleBreaks, ruleProblems, rulesText, type TradeRules } from "./trade-rules";

/** Goals Jaguar counts by itself. */
export const GOALS = {
  stop: "with a stop loss",
  rules: "that keep every rule",
} as const;
/**
 * "chosen" is trades that keep the level's own rules, also counted by Jaguar.
 * "own" is in the mentor's words, and only the mentor can say it's done.
 */
export type Goal = keyof typeof GOALS | "chosen" | "own";

/** One step of the path, with what it takes to finish it. */
export type Level = {
  /** Stays the same when levels are renamed or reordered, so students placed on it stay there. */
  id: string;
  name: string;
  /** How many trades finish it. */
  trades: number;
  goal: Goal;
  /** One miss starts the count again. Harder, so it's the mentor's choice. */
  inARow: boolean;
  /** The level's own rules, for the goal "chosen"; null for the others. */
  rules: TradeRules | null;
  /** What the student has to do, for the mentor's own goal; empty for the others. */
  task: string;
};

/** The mentor put a student on a level; `to` is null for "finished them all". */
export type LevelMove = { studentId: string; to: string | null; at: number };

/** How many levels, and how much each may ask. The database has the same limits. */
export const LEVEL_LIMITS = {
  levels: 8,
  name: { min: 2, max: 30 },
  trades: { min: 1, max: 500 },
  task: { min: 3, max: 120 },
} as const;

/** A path to start from; the mentor changes any of it. */
export const SUGGESTED_LEVELS: Level[] = [
  {
    id: "stop",
    name: "Always a stop",
    trades: 10,
    goal: "stop",
    inARow: false,
    task: "",
    rules: null,
  },
  {
    id: "rules",
    name: "Keep the rules",
    trades: 20,
    goal: "rules",
    inARow: false,
    task: "",
    rules: null,
  },
  {
    id: "steady",
    name: "Steady hands",
    trades: 10,
    goal: "rules",
    inARow: true,
    task: "",
    rules: null,
  },
];

/** "20 trades that keep every rule, in a row" */
export function levelText(l: Level): string {
  if (l.goal === "own") return l.task;
  const trades = `${l.trades} ${l.trades === 1 ? "trade" : "trades"}`;
  if (l.goal === "chosen")
    return `${trades}${l.inARow ? " in a row" : ""}: ${l.rules ? rulesText(l.rules).join(", ") : ""}`;
  return `${trades} ${GOALS[l.goal]}${l.inARow ? ", in a row" : ""}`;
}

/** "12 of 20 trades that keep every rule", or the mentor's own goal. */
export const levelDone = (l: Level, done: number) =>
  l.goal === "own" ? l.task : `${done} of ${levelText(l)}`;

/** Where a student is. `index` equals the number of levels once all are finished. */
export type LevelAt = { index: number; done: number };

/**
 * Which trades count for a level. Every trade goes in, also those before the
 * level began: a daily limit has to know about the whole day.
 */
function countsFor(level: Level, all: CheckedTrade[]): (t: CheckedTrade) => boolean {
  if (level.goal === "stop") return (t) => t.riskPct !== null;
  if (level.goal === "rules") return (t) => t.breaks.length === 0;
  if (!level.rules) return () => false;
  const breaks = ruleBreaks(all, level.rules);
  return (t) => breaks.get(t)?.length === 0;
}

/** The level after this one, or null after the last. */
export const nextLevelId = (levels: Level[], index: number) => levels[index + 1]?.id ?? null;

/** The newest move that still counts: one to a level since removed is passed over. */
export const standingMove = (levels: Level[], moves: LevelMove[], studentId: string) =>
  moves.findLast(
    (m) => m.studentId === studentId && (m.to === null || levels.some((l) => l.id === m.to)),
  );

/**
 * Trades are used once, oldest first: the ones that finish a level don't count
 * again for the next. Bad trades never take a level away. When the mentor has
 * placed the student, counting starts there, with the trades closed after it.
 */
export function levelAt(levels: Level[], oldestFirst: CheckedTrade[], placed?: LevelMove): LevelAt {
  const start = placed ? levels.findIndex((l) => l.id === placed.to) : 0;
  let index = start < 0 ? levels.length : start;
  let done = 0;
  let counts = levels[index] && countsFor(levels[index], oldestFirst);
  for (const t of oldestFirst) {
    if (index === levels.length) break;
    if (placed && t.closedAt <= placed.at) continue;
    const level = levels[index];
    if (level.goal === "own") break; // only the mentor moves them on from here
    if (counts(t)) done += 1;
    else if (level.inARow) done = 0;
    if (done >= level.trades) {
      index += 1;
      done = 0;
      counts = levels[index] && countsFor(levels[index], oldestFirst);
    }
  }
  return { index, done };
}

// ------------------------------------------------------------------ the form --

/** A level as it is typed. */
export type LevelForm = Omit<Level, "trades" | "rules"> & { trades: string; rules: RulesForm };

/** A saved level, back on screen to be changed. */
export const levelFormOf = (l: Level): LevelForm => ({
  ...l,
  trades: l.goal === "own" ? "" : String(l.trades),
  rules: l.rules ? rulesFormOf(l.rules) : NO_RULES,
});

/** A level only counts trades that keep its rules and never stops one, so neither is offered. */
export const levelRulesOf = (f: LevelForm, timeZone: string): TradeRules => ({
  ...rulesOf(f.rules, timeZone),
  strict: [],
  countBroken: true,
});

/** `timeZone` is the class's: its midnight ends a day. */
export const levelOf = (f: LevelForm, timeZone: string): Level => ({
  ...f,
  name: cleanText(f.name),
  trades: f.goal === "own" ? 0 : typedNumber(f.trades),
  task: f.goal === "own" ? cleanText(f.task) : "",
  rules: f.goal === "chosen" ? levelRulesOf(f, timeZone) : null,
});

/** What's wrong with the first level that has something wrong, or undefined. */
export function levelProblem(levels: Level[]): string | undefined {
  if (levels.length > LEVEL_LIMITS.levels) return `Use ${LEVEL_LIMITS.levels} levels at most.`;
  for (const [i, l] of levels.entries()) {
    const { name, trades, task } = LEVEL_LIMITS;
    if (l.name.length < name.min || l.name.length > name.max)
      return `Give level ${i + 1} a name of 2 to 30 letters.`;
    if (hasLink(l.name) || hasLink(l.task)) return `Leave web addresses out of level ${i + 1}.`;
    if (l.goal === "own") {
      if (l.task.length < task.min || l.task.length > task.max)
        return `Say what level ${i + 1} asks for, in 3 to 120 letters.`;
    } else if (!Number.isInteger(l.trades) || l.trades < trades.min || l.trades > trades.max)
      return `Level ${i + 1} needs a whole number of trades, 1 to 500.`;
    if (l.goal === "chosen") {
      if (!l.rules || rulesText(l.rules).length === 0)
        return `Switch on at least one rule for level ${i + 1}.`;
      if (Object.keys(ruleProblems(l.rules)).length > 0)
        return `Check the rules of level ${i + 1}.`;
    }
  }
  return undefined;
}

const isGoal = (v: unknown): v is Goal =>
  v === "own" || v === "chosen" || (typeof v === "string" && Object.hasOwn(GOALS, v));

/** Each level with an id of its own; those saved before levels had one get it from their place. */
function withIds<T extends { id: string }>(levels: T[]): T[] {
  const used = new Set<string>();
  return levels.map((l, i) => {
    let id = typeof l.id === "string" && l.id ? l.id : `level-${i + 1}`;
    while (used.has(id)) id += "-again";
    used.add(id);
    return { ...l, id };
  });
}

/** The half-filled form as saved. */
export const readLevelForms = (v: unknown): LevelForm[] =>
  withIds(
    asList<LevelForm>(v)
      .slice(0, LEVEL_LIMITS.levels)
      .map((l) => ({
        id: l.id,
        name: typeof l.name === "string" ? l.name : "",
        trades: typeof l.trades === "string" ? l.trades : "",
        goal: isGoal(l.goal) ? l.goal : "rules",
        inARow: l.inARow === true,
        task: typeof l.task === "string" ? l.task : "",
        rules: readRulesForm(l.rules),
      })),
  );

/**
 * A level's own rules, or null when any of them is damaged: a limit that can't
 * be read must not quietly become "no limit" and move students up.
 */
function readLevelRules(v: unknown, zone: string): TradeRules | null {
  const saved = asRecord<TradeRules>(v);
  if (!saved) return null;
  const rules = readRules(saved, zone);
  const changed = (Object.keys(rules) as (keyof TradeRules)[]).some(
    (key) => key !== "strict" && JSON.stringify(saved[key]) !== JSON.stringify(rules[key]),
  );
  const sound = Object.keys(ruleProblems(rules)).length === 0 && rulesText(rules).length > 0;
  return !changed && sound ? rules : null;
}

/** Saved levels that make sense; one that doesn't is left out. */
export const readLevels = (v: unknown, zone: string): Level[] =>
  withIds(
    asList<Level>(v)
      .map((l) => ({ ...l, rules: l.goal === "chosen" ? readLevelRules(l.rules, zone) : null }))
      .filter(
        (l) =>
          typeof l.name === "string" &&
          l.name &&
          isGoal(l.goal) &&
          (l.goal !== "chosen" || l.rules) &&
          (l.goal === "own" ? typeof l.task === "string" && l.task : Number.isInteger(l.trades)),
      )
      .slice(0, LEVEL_LIMITS.levels)
      .map((l) => ({
        id: l.id,
        name: l.name,
        trades: l.goal === "own" ? 0 : l.trades,
        goal: l.goal,
        inARow: l.inARow === true,
        task: l.goal === "own" ? l.task : "",
        rules: l.rules,
      })),
  );

/** Saved moves, each checked by itself: an odd one is left out. */
export const readMoves = (v: unknown): LevelMove[] =>
  asList<LevelMove>(v)
    .filter(
      (m) =>
        typeof m.studentId === "string" &&
        (m.to === null || typeof m.to === "string") &&
        Number.isFinite(m.at),
    )
    .map(({ studentId, to, at }) => ({ studentId, to, at }));

/** Takes back the newest move of one student. */
export function undoMove(moves: LevelMove[], studentId: string): LevelMove[] {
  const i = moves.findLastIndex((m) => m.studentId === studentId);
  return i < 0 ? moves : moves.toSpliced(i, 1);
}
