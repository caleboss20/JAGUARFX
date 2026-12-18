/**
 * Your own safety stop in a prop-firm challenge.
 *
 * A firm fails you the moment equity touches its daily or total loss limit.
 * Most traders don't fail because their strategy is bad, but because one bad
 * day breaks a rule before their edge has time to play out. So you turn the
 * firm's rules into your own, a little tighter: "stop me at 4% for the day"
 * when the firm's limit is 5%.
 *
 * Measured exactly like the firm's rules (rules.ts): the daily stop from the
 * firm's day base, the total stop from the starting balance (or from the
 * highest balance when the firm's max loss trails), on equity. Only the
 * percentages are yours.
 *
 * Once reached it holds: for the rest of the firm's day (daily), or until you
 * change it (total), so a bounce back doesn't quietly undo it. "Lock" stops
 * new orders and holds waiting ones; "warn" tells you once. It is always
 * yours to change or switch off: Jaguar advises, never forces. The firm's own
 * rules still apply on top, unchanged.
 *
 * Pure: tested in safety-stop.test.ts. The engine (paper-engine.ts) latches it
 * and locks; the server watcher (server-watch.ts) holds fills while it's locked.
 */
import { firmDay, type ChallengePreset } from "./rules";

export type SafetyMode = "lock" | "warn";

export type SafetyStop = {
  /** Your daily stop, % of the starting balance (below the firm's). Undefined = none. */
  dailyPct?: number;
  /** Your total stop, % of the starting balance (below the firm's). Undefined = none. */
  maxPct?: number;
  mode: SafetyMode;
  /** The firm day on which the daily stop was reached (holds until that day ends). */
  hitDay?: string;
  /** The total stop was reached (holds until you change it). */
  hitMax?: boolean;
  /** When it was last reached (ms), for the message. */
  hitAt?: number;
};

/**
 * Suggested share of the firm's limit: stopping at 80% leaves a buffer for a
 * trade that slips past its stop, a spread that widens at news, or a gap.
 */
export const SUGGESTED_SHARE = 0.8;
/** Suggestions are rounded to half a percent, easy to read and remember. */
const STEP = 0.5;

const roundDown = (pct: number) => Math.floor(pct / STEP) * STEP;
const cents = (n: number) => Math.round(n * 100) / 100;

/** The safety stop Jaguar suggests for a firm's rules (locks, both stops on). */
export function suggestedSafety(
  preset: Pick<ChallengePreset, "dailyLossPct" | "maxLossPct">,
): SafetyStop {
  return {
    dailyPct: Math.max(STEP, roundDown(preset.dailyLossPct * SUGGESTED_SHARE)),
    maxPct: Math.max(STEP, roundDown(preset.maxLossPct * SUGGESTED_SHARE)),
    mode: "lock",
  };
}

/**
 * A percentage typed by the trader: undefined when the box is empty (that
 * stop is off), NaN when it isn't a number (safetyProblem says so).
 */
export function parsePct(text: string): number | undefined {
  const t = text.trim().replace(/%$/, "").trim();
  if (t === "") return undefined;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

/** Why these numbers can't be saved, in plain words, or null when they're fine. */
export function safetyProblem(
  s: Pick<SafetyStop, "dailyPct" | "maxPct">,
  preset: Pick<ChallengePreset, "dailyLossPct" | "maxLossPct">,
): string | null {
  const check = (pct: number | undefined, firm: number, what: string) => {
    if (pct === undefined) return null;
    if (!Number.isFinite(pct) || pct <= 0) return `Your ${what} needs to be above 0%.`;
    if (pct >= firm)
      return `Your ${what} needs to be below the firm's ${firm}%, so you stop before the firm stops you.`;
    return null;
  };
  return (
    check(s.dailyPct, preset.dailyLossPct, "daily stop") ??
    check(s.maxPct, preset.maxLossPct, "total stop")
  );
}

export type SafetyInput = {
  preset: Pick<ChallengePreset, "maxLossType" | "dayShiftHours">;
  startingBalance: number;
  equity: number;
  /** Higher of balance or equity when today's firm day began (as for the firm's rule). */
  dayBase: number;
  /** Highest balance or equity reached (for a trailing max loss). */
  high: number;
  /** Today's firm day ("2026-12-17"). */
  dayKey: string;
};

/** One of your stops: how much of it is used, and where it sits. */
export type SafetyLine = { limit: number; used: number; floor: number; reached: boolean };

export type SafetyStatus = {
  daily?: SafetyLine;
  max?: SafetyLine;
  /** Which stop the equity is at or below right now (total first: it matters more). */
  reachedNow?: "daily" | "max";
  /** Trading is locked by your own stop (lock mode, and reached and holding). */
  locked: boolean;
  /** Reached and holding, in either mode (what the strip and toasts say). */
  holding?: "daily" | "max";
};

function line(equity: number, from: number, pct: number, startingBalance: number): SafetyLine {
  const limit = cents((pct / 100) * startingBalance);
  const floor = cents(from - limit);
  return {
    limit,
    floor,
    used: Math.min(limit, Math.max(0, cents(from - equity))),
    reached: equity <= floor + 1e-9,
  };
}

/** Where your safety stop stands right now. */
export function safetyStatus(i: SafetyInput, s: SafetyStop | undefined): SafetyStatus {
  if (!s) return { locked: false };
  const maxFrom =
    i.preset.maxLossType === "trailing" ? Math.max(i.startingBalance, i.high) : i.startingBalance;
  const daily = s.dailyPct ? line(i.equity, i.dayBase, s.dailyPct, i.startingBalance) : undefined;
  const max = s.maxPct ? line(i.equity, maxFrom, s.maxPct, i.startingBalance) : undefined;
  const reachedNow = max?.reached ? "max" : daily?.reached ? "daily" : undefined;
  const holding =
    s.hitMax && s.maxPct ? "max" : s.hitDay === i.dayKey && s.dailyPct ? "daily" : undefined;
  return { daily, max, reachedNow, holding, locked: s.mode === "lock" && !!holding };
}

/** The stop with this moment's reach recorded (latched), or the same object when nothing new. */
export function latchSafety(
  s: SafetyStop,
  status: SafetyStatus,
  dayKey: string,
  now: number,
): SafetyStop {
  if (status.reachedNow === "max" && !s.hitMax) return { ...s, hitMax: true, hitAt: now };
  if (status.reachedNow === "daily" && s.hitDay !== dayKey)
    return { ...s, hitDay: dayKey, hitAt: now };
  return s;
}

/** Why new orders are blocked by your own stop, in plain words (lock mode only). */
export function safetyLockText(holding: "daily" | "max", pct: number): string {
  return holding === "daily"
    ? `Your own safety stop: you reached your ${pct}% daily stop, so new trades wait until the firm's day resets. You set this to stop before the firm stops you; change it on the challenge page.`
    : `Your own safety stop: you reached your ${pct}% total stop, before the firm's limit. Take a break and review your trades; change or switch off the stop on the challenge page to trade again.`;
}

/**
 * Does your safety stop hold a waiting order that would fill at `at`? For the
 * server's minute watcher, which sees only the saved challenge (lock mode,
 * reached and still holding at that moment).
 */
export function safetyHoldsFill(
  s: SafetyStop | undefined,
  preset: Pick<ChallengePreset, "dayShiftHours"> | undefined,
  at: number,
): boolean {
  if (!s || s.mode !== "lock") return false;
  if (s.hitMax && s.maxPct) return true;
  return !!s.dailyPct && !!s.hitDay && s.hitDay === firmDay(at, preset);
}
