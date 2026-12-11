/**
 * Time spent: how long you were really in Jaguar, and how much of it on the
 * charts, per day; added up for today, this week, this month, this year and
 * all time. So "I've been trading for years" becomes a number you can see.
 *
 * Only real time counts. The tracker (components/time-tracker.tsx) ticks
 * every TICK_MS while the tab is visible and you've used the mouse or
 * keyboard in the last IDLE_MS. Several open tabs share one count: a tick
 * that comes less than half a tick after the last one (from another tab) adds
 * nothing. Pure: time-spent.test.ts.
 */
import { dayKey } from "@/features/journal/journal-stats";
import { parseStored } from "@/lib/stored";

export const TIME_SPENT_KEY = "jaguar-time-spent";
/** How often the tracker counts. */
export const TICK_MS = 15_000;
/** No mouse or keyboard for this long: you've stepped away, so time stops. */
export const IDLE_MS = 2 * 60_000;

/** Seconds per local day: [in the app, on the charts]. */
export type TimeSpent = { days: Record<string, [number, number]>; last: number };
export const NO_TIME: TimeSpent = { days: {}, last: 0 };

/** Saved data read back safely (damaged or odd values become nothing). */
export function readTimeSpent(raw: string | null): TimeSpent {
  const v = parseStored<Partial<TimeSpent>>(raw, {});
  const days: TimeSpent["days"] = {};
  for (const [k, d] of Object.entries(v.days ?? {}))
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(d))
      days[k] = [Math.max(0, Number(d[0]) || 0), Math.max(0, Number(d[1]) || 0)];
  return { days, last: typeof v.last === "number" && Number.isFinite(v.last) ? v.last : 0 };
}

/**
 * One tick: add the time since the last tick (at most one and a half ticks,
 * so a sleeping laptop never counts) to today, and to chart time if you're on
 * a chart. Unchanged when another tab counted moments ago.
 */
export function addTick(s: TimeSpent, now: number, onChart: boolean): TimeSpent {
  const since = now - s.last;
  if (s.last && since >= 0 && since < TICK_MS / 2) return s;
  const add = s.last && since > 0 ? Math.min(since, TICK_MS * 1.5) : TICK_MS;
  const sec = Math.round(add / 1000);
  const key = dayKey(now);
  const [app, chart] = s.days[key] ?? [0, 0];
  return {
    days: { ...s.days, [key]: [app + sec, onChart ? chart + sec : chart] },
    last: now,
  };
}

export type TimeTotals = { app: number; chart: number; days: number };
export type TimeSummary = {
  today: TimeTotals;
  week: TimeTotals;
  month: TimeTotals;
  year: TimeTotals;
  all: TimeTotals;
  /** Since this day (the first one with time). */
  since?: string;
  /** The last 7 days, oldest first, for the small bars. */
  last7: { key: string; app: number; chart: number }[];
};

const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // weeks start on Monday
  return x;
};

/** Totals in seconds; `days` = days you actually used Jaguar in that period. */
export function summarize(s: TimeSpent, now: number): TimeSummary {
  const d = new Date(now);
  const today = dayKey(now);
  const week = dayKey(startOfWeek(d).getTime());
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const zero = (): TimeTotals => ({ app: 0, chart: 0, days: 0 });
  const out = { today: zero(), week: zero(), month: zero(), year: zero(), all: zero() };
  const add = (t: TimeTotals, app: number, chart: number) => {
    t.app += app;
    t.chart += chart;
    if (app > 0) t.days += 1;
  };
  for (const [key, [app, chart]] of Object.entries(s.days)) {
    add(out.all, app, chart);
    if (key.startsWith(year)) add(out.year, app, chart);
    if (key.startsWith(month)) add(out.month, app, chart);
    if (key >= week && key <= today) add(out.week, app, chart);
    if (key === today) add(out.today, app, chart);
  }
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (6 - i));
    const key = dayKey(x.getTime());
    const [app, chart] = s.days[key] ?? [0, 0];
    return { key, app, chart };
  });
  const keys = Object.keys(s.days)
    .filter((k) => s.days[k][0] > 0)
    .sort();
  return { ...out, since: keys[0], last7 };
}

/** "2 h 15 min", "45 min", "under 1 min", "0 min", or "312 h" for long totals. */
export function formatDuration(sec: number): string {
  const min = Math.floor(sec / 60);
  const h = Math.floor(min / 60);
  if (h >= 100) return `${h.toLocaleString("en-US")} h`;
  if (h > 0) return `${h} h ${min % 60} min`;
  if (sec > 0 && min === 0) return "under 1 min";
  return `${min} min`;
}
