/**
 * Your daily streak, like a language app: every day you trade (paper) or
 * practise (a backtest trade), the streak grows by one. Miss a whole day and
 * it starts again from zero. Today doesn't break it until today is over, so
 * the morning shows "keep it alive" rather than a reset.
 */
import { dayKey } from "@/features/journal/journal-stats";

const DAY = 86_400_000;

export type Streak = {
  /** Days in a row, ending today (if active today) or yesterday. */
  current: number;
  best: number;
  /** Did you trade or practise today already? */
  doneToday: boolean;
  /** The last 7 days, oldest first: active or not. */
  week: { key: string; active: boolean; today: boolean }[];
};

/** Day keys (local calendar) N days before `now`. */
function keyBack(now: number, n: number) {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return dayKey(d.getTime());
}

export function computeStreak(activeTimes: number[], now: number): Streak {
  const days = new Set(activeTimes.map(dayKey));
  const doneToday = days.has(dayKey(now));
  // Count back from today (or yesterday, if today isn't done yet).
  let current = 0;
  for (let n = doneToday ? 0 : 1; days.has(keyBack(now, n)); n++) current++;
  // Best run ever.
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const k of sorted) {
    const next = prev && dayKey(new Date(`${prev}T12:00:00`).getTime() + DAY);
    run = next === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const key = keyBack(now, 6 - i);
    return { key, active: days.has(key), today: i === 6 };
  });
  return { current, best: Math.max(best, current), doneToday, week };
}

// ---------------------------------------------------------------------------
// Practice days (backtests), kept in this browser
// ---------------------------------------------------------------------------

const KEY = "jaguar-practice-days";

export function readPracticeDays(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "number") : [];
  } catch {
    return [];
  }
}

/** Marks today as a practice day (a backtest trade). */
export function markPracticeDay(now = Date.now()) {
  const list = readPracticeDays();
  if (list.some((t) => dayKey(t) === dayKey(now))) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...list, now].slice(-400)));
  } catch {
    // Storage blocked: the streak just won't count it.
  }
}

// ---------------------------------------------------------------------------
// Streak reset (a blown Wild account costs your streak)
// ---------------------------------------------------------------------------

const SINCE_KEY = "jaguar-streak-since";

/** Days before this time no longer count toward the streak (0 = all count). */
export function readStreakSince(): number {
  try {
    return Number(localStorage.getItem(SINCE_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** Starts your streak again from zero (today won't count either). */
export function resetStreak(now = Date.now()) {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0); // from tomorrow: the day you blew it doesn't count
  try {
    localStorage.setItem(SINCE_KEY, String(d.getTime()));
  } catch {}
}
