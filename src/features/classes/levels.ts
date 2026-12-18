/**
 * Levels: the path a mentor lays out. Students move up by discipline, never by
 * profit: each level asks for a number of trades that had a stop loss, or kept
 * every rule, if the mentor wants in a row. No screen here; see levels-*.tsx.
 */
import { asList } from "@/lib/stored";
import type { CheckedTrade } from "./class-rules";
import { cleanText, hasLink, typedNumber } from "./class-text";

export const GOALS = {
  stop: "with a stop loss",
  rules: "that keep every rule",
} as const;
export type Goal = keyof typeof GOALS;

export type Level = {
  name: string;
  /** How many trades finish it. */
  trades: number;
  goal: Goal;
  /** One miss starts the count again. Harder, so it's the mentor's choice. */
  inARow: boolean;
};

export const LEVEL_LIMITS = {
  levels: 8,
  name: { min: 2, max: 30 },
  trades: { min: 1, max: 500 },
} as const;

/** A path to start from; the mentor changes any of it. */
export const SUGGESTED_LEVELS: Level[] = [
  { name: "Always a stop", trades: 10, goal: "stop", inARow: false },
  { name: "Keep the rules", trades: 20, goal: "rules", inARow: false },
  { name: "Steady hands", trades: 10, goal: "rules", inARow: true },
];

/** "20 trades that keep every rule, in a row" */
export const levelText = (l: Level) =>
  `${l.trades} ${l.trades === 1 ? "trade" : "trades"} ${GOALS[l.goal]}${l.inARow ? ", in a row" : ""}`;

/** Where a student is. `index` equals the number of levels once all are finished. */
export type LevelAt = { index: number; done: number };

const meets = (t: CheckedTrade, goal: Goal) =>
  goal === "stop" ? t.riskPct !== null : t.breaks.length === 0;

/**
 * Trades are used once, oldest first: the ones that finish a level don't count
 * again for the next. A level, once reached, is never lost.
 */
export function levelAt(levels: Level[], oldestFirst: CheckedTrade[]): LevelAt {
  let index = 0;
  let done = 0;
  for (const t of oldestFirst) {
    if (index === levels.length) break;
    const level = levels[index];
    if (meets(t, level.goal)) done += 1;
    else if (level.inARow) done = 0;
    if (done >= level.trades) {
      index += 1;
      done = 0;
    }
  }
  return { index, done };
}

// ------------------------------------------------------------------ the form --

/** A level as it is typed. */
export type LevelForm = Omit<Level, "trades"> & { trades: string };

export const levelFormOf = (l: Level): LevelForm => ({ ...l, trades: String(l.trades) });
export const levelOf = (f: LevelForm): Level => ({
  ...f,
  name: cleanText(f.name),
  trades: typedNumber(f.trades),
});

/** What's wrong with the first level that has something wrong, or undefined. */
export function levelProblem(levels: Level[]): string | undefined {
  if (levels.length > LEVEL_LIMITS.levels) return `Use ${LEVEL_LIMITS.levels} levels at most.`;
  for (const [i, l] of levels.entries()) {
    const { name, trades } = LEVEL_LIMITS;
    if (l.name.length < name.min || l.name.length > name.max)
      return `Give level ${i + 1} a name of 2 to 30 letters.`;
    if (hasLink(l.name)) return `Leave web addresses out of level ${i + 1}.`;
    if (!Number.isInteger(l.trades) || l.trades < trades.min || l.trades > trades.max)
      return `Level ${i + 1} needs a whole number of trades, 1 to 500.`;
  }
  return undefined;
}

const isGoal = (v: unknown): v is Goal => typeof v === "string" && Object.hasOwn(GOALS, v);

/** The half-filled form as saved. */
export const readLevelForms = (v: unknown): LevelForm[] =>
  asList<LevelForm>(v)
    .slice(0, LEVEL_LIMITS.levels)
    .map((l) => ({
      name: typeof l.name === "string" ? l.name : "",
      trades: typeof l.trades === "string" ? l.trades : "",
      goal: isGoal(l.goal) ? l.goal : "rules",
      inARow: l.inARow === true,
    }));

/** Saved levels that make sense; one that doesn't is left out. */
export const readLevels = (v: unknown): Level[] =>
  asList<Level>(v)
    .filter(
      (l) => typeof l.name === "string" && l.name && Number.isInteger(l.trades) && isGoal(l.goal),
    )
    .slice(0, LEVEL_LIMITS.levels)
    .map((l) => ({ name: l.name, trades: l.trades, goal: l.goal, inARow: l.inARow === true }));
