/**
 * How ready you are for a firm's challenge, from your own tries here:
 * ready = 3 passes in a row on the same challenge (IDEAS 6b, 10). Also why
 * you fail across tries (11), and whether your own practice trades would
 * pass a firm's rules (9). Pure: tested in readiness.test.ts.
 */
import { firmDay, presetById, type ChallengePreset } from "./rules";

/** One challenge account (one phase of one try), as much as readiness needs. */
export type TryAccount = {
  preset: string;
  size: number;
  tryNo: number;
  phase: number;
  since: number;
  failedAt?: number;
  failRule?: "daily" | "max";
  passedAt?: number;
  /** Trading days on this account. */
  days: number;
};

export type TryResult = {
  key: string;
  preset: string;
  size: number;
  tryNo: number;
  since: number;
  /** Passed = reached the funded account. */
  result: "passed" | "failed" | "running";
  failRule?: "daily" | "max";
  /** The phase it failed in. */
  failPhase?: number;
  days: number;
};

/** Group the phases of each try into one result. */
export function tryResults(accounts: TryAccount[]): TryResult[] {
  const byTry = new Map<string, TryAccount[]>();
  for (const a of accounts) {
    const k = `${a.preset}|${a.size}|${a.tryNo}`;
    byTry.set(k, [...(byTry.get(k) ?? []), a]);
  }
  return [...byTry.entries()]
    .map(([key, list]) => {
      const first = list.reduce((a, b) => (a.since < b.since ? a : b));
      const failed = list.find((a) => a.failedAt);
      const funded = list.some((a) => a.phase === 0);
      return {
        key,
        preset: first.preset,
        size: first.size,
        tryNo: first.tryNo,
        since: first.since,
        result: funded ? "passed" : failed ? "failed" : "running",
        failRule: failed?.failRule,
        failPhase: failed?.phase,
        days: list.filter((a) => a.phase !== 0).reduce((n, a) => n + a.days, 0),
      } satisfies TryResult;
    })
    .sort((a, b) => a.since - b.since);
}

export const READY_AFTER = 3;

export type Readiness = {
  preset: ChallengePreset;
  tries: number;
  passes: number;
  fails: number;
  /** Passes in a row, counting back from the last finished try. */
  streak: number;
  pct: number;
  ready: boolean;
  /** The rule that ended most tries. */
  mostFail?: { rule: "daily" | "max"; count: number };
  /** The passing tries of the current streak (for the certificate). */
  streakTries: TryResult[];
};

/** Readiness for each challenge you tried (Instant has no challenge to pass, so it's left out). */
export function readiness(results: TryResult[]): Readiness[] {
  const ids = [...new Set(results.map((r) => r.preset))];
  return ids
    .map((id): Readiness | undefined => {
      const preset = presetById(id);
      if (!preset || preset.steps === 0) return undefined;
      const mine = results.filter((r) => r.preset === id);
      const done = mine.filter((r) => r.result !== "running");
      const streakTries: TryResult[] = [];
      for (let i = done.length - 1; i >= 0 && done[i].result === "passed"; i--)
        streakTries.unshift(done[i]);
      const fails = done.filter((r) => r.result === "failed");
      const daily = fails.filter((r) => r.failRule === "daily").length;
      const max = fails.length - daily;
      const streak = streakTries.length;
      return {
        preset,
        tries: mine.length,
        passes: done.length - fails.length,
        fails: fails.length,
        streak,
        pct: Math.round((Math.min(streak, READY_AFTER) / READY_AFTER) * 100),
        ready: streak >= READY_AFTER,
        mostFail: fails.length
          ? daily >= max
            ? { rule: "daily" as const, count: daily }
            : { rule: "max" as const, count: max }
          : undefined,
        streakTries: streakTries.slice(-READY_AFTER),
      };
    })
    .filter((r): r is Readiness => !!r)
    .sort((a, b) => b.pct - a.pct || b.tries - a.tries);
}

export type RuleFit = {
  result: "passed" | "failed" | "not yet";
  /** Plain sentence: what happened and when. */
  text: string;
};

/**
 * Would these closed trades have passed phase 1 of a firm's challenge?
 * Played in order on an account of `size`: the daily limit from each firm
 * day's starting balance, the max loss line (static, or trailing on closed
 * balance), and the target. Closed results only: losses while a trade was
 * open aren't known here, so the real result can only be worse.
 */
export function ruleFit(
  preset: ChallengePreset,
  size: number,
  trades: { closedAt: number; pnl: number }[],
): RuleFit {
  const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const dailyAmount = (preset.dailyLossPct / 100) * size;
  const maxAmount = (preset.maxLossPct / 100) * size;
  const target = size * (1 + (preset.targets[0] ?? 10) / 100);
  let balance = size;
  let high = size;
  let day = "";
  let dayBase = size;
  const days = new Set<string>();
  for (const [i, t] of sorted.entries()) {
    const k = firmDay(t.closedAt, preset);
    if (k !== day) {
      day = k;
      dayBase = balance;
    }
    days.add(k);
    balance += t.pnl;
    const maxLine = (preset.maxLossType === "trailing" ? high : size) - maxAmount;
    if (balance <= dayBase - dailyAmount)
      return {
        result: "failed",
        text: `Failed on trade ${i + 1}: that day's losses went past the ${preset.dailyLossPct}% daily limit.`,
      };
    if (balance <= maxLine)
      return {
        result: "failed",
        text: `Failed on trade ${i + 1}: the balance reached the max loss line.`,
      };
    high = Math.max(high, balance);
    if (balance >= target && days.size >= preset.minDays)
      return {
        result: "passed",
        text: `Passed on trade ${i + 1}, after ${days.size} trading ${days.size === 1 ? "day" : "days"}.`,
      };
  }
  return {
    result: "not yet",
    text: sorted.length
      ? `No limit broken, but the ${preset.targets[0]}% target wasn't reached in ${sorted.length} trades.`
      : "No closed trades yet.",
  };
}
