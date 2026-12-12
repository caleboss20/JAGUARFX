/**
 * Numbers for the journal's calendar and summaries. Pure functions only, so
 * every figure is unit-tested (journal-stats.test.ts).
 *
 * Days are the trader's LOCAL calendar days (a trade belongs to the day it
 * closed), weeks start on Monday, like most trading journals.
 */
import { resultR, type StoryTrade } from "./trade-story";

export type StatTrade = StoryTrade & { id: string };

/** How results are shown: money, % of the starting balance, or R. */
export type Unit = "$" | "%" | "R";

/** "2026-12-02": a local calendar day, safe as a map key. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Last in, first out (the founder, 12 Dec 2026): the trade you closed most
 * recently on top, like a stack. By close time, never by the order trades
 * were saved in (the server watcher and catch-up can save them later); a tie
 * puts the one opened later first.
 */
export function newestFirst<T extends { closedAt: number; openedAt: number }>(trades: T[]): T[] {
  return [...trades].sort((a, b) => b.closedAt - a.closedAt || b.openedAt - a.openedAt);
}

/** A trade's result in the chosen unit. */
export function valueIn(t: StatTrade, unit: Unit, startingBalance: number): number {
  if (unit === "R") return resultR(t);
  if (unit === "%") return startingBalance > 0 ? (t.pnl / startingBalance) * 100 : 0;
  return t.pnl;
}

export type DayStats = {
  trades: number;
  wins: number;
  total: number;
  /** Each trade's outcome in the order it closed (true = win), e.g. lost, lost, won. */
  sequence: boolean[];
};

/** Per-day totals (in `unit`) for every day that had a closed trade. */
export function byDay(
  trades: StatTrade[],
  unit: Unit,
  startingBalance: number,
): Map<string, DayStats> {
  const days = new Map<string, DayStats>();
  const inOrder = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  for (const t of inOrder) {
    const key = dayKey(t.closedAt);
    const d = days.get(key) ?? { trades: 0, wins: 0, total: 0, sequence: [] };
    d.trades += 1;
    if (t.pnl > 0) d.wins += 1;
    d.sequence.push(t.pnl > 0);
    d.total += valueIn(t, unit, startingBalance);
    days.set(key, d);
  }
  return days;
}

/**
 * The calendar grid for a month: full weeks (Monday first), 35 or 42 days,
 * including the trailing / leading days of the neighbouring months.
 */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - offset);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
  return Array.from(
    { length: cells },
    (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
}

/** Trades that closed in the given month. */
export function inMonth(trades: StatTrade[], year: number, month: number): StatTrade[] {
  return trades.filter((t) => {
    const d = new Date(t.closedAt);
    return d.getFullYear() === year && d.getMonth() === month;
  });
}

export type Summary = {
  trades: number;
  wins: number;
  losses: number;
  /** 0-100 */
  winRate: number;
  /** Average result per trade in R: what each trade earns you on average. */
  expectancyR: number;
  avgWin: number;
  avgLoss: number;
  best: number;
  worst: number;
  total: number;
  /** Time spent in trades (ms): all of them added up, the average, and winners vs losers. */
  timeTotal: number;
  timeAvg: number;
  timeWinAvg: number;
  timeLossAvg: number;
};

/** Headline numbers for a set of trades (money values in `unit`, expectancy always in R). */
export function summarize(trades: StatTrade[], unit: Unit, startingBalance: number): Summary {
  const values = trades.map((t) => valueIn(t, unit, startingBalance));
  const wins = values.filter((v, i) => trades[i].pnl > 0);
  const losses = values.filter((v, i) => trades[i].pnl <= 0);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return {
    trades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    expectancyR: avg(trades.map(resultR)),
    avgWin: avg(wins),
    avgLoss: avg(losses),
    best: values.length ? Math.max(...values) : 0,
    worst: values.length ? Math.min(...values) : 0,
    total: values.reduce((a, b) => a + b, 0),
    ...holdTimes(trades),
  };
}

/** How long trades stayed open (ms): total, average, and winners vs losers on average. */
export function holdTimes(trades: { openedAt: number; closedAt: number; pnl: number }[]) {
  const held = (t: { openedAt: number; closedAt: number }) => Math.max(0, t.closedAt - t.openedAt);
  const avg = (ts: typeof trades) =>
    ts.length ? ts.reduce((a, t) => a + held(t), 0) / ts.length : 0;
  return {
    timeTotal: trades.reduce((a, t) => a + held(t), 0),
    timeAvg: avg(trades),
    timeWinAvg: avg(trades.filter((t) => t.pnl > 0)),
    timeLossAvg: avg(trades.filter((t) => t.pnl <= 0)),
  };
}

/** Buckets for the "results in R" chart. */
export const R_BUCKETS = [
  { label: "≤ −2R", min: -Infinity, max: -2 },
  { label: "−2 to −1R", min: -2, max: -1 },
  { label: "−1 to 0R", min: -1, max: 0 },
  { label: "0 to 1R", min: 0, max: 1 },
  { label: "1 to 2R", min: 1, max: 2 },
  { label: "≥ 2R", min: 2, max: Infinity },
] as const;

/** How many trades fell in each R bucket (a bucket includes its upper edge, except 0). */
export function rDistribution(trades: StatTrade[]): number[] {
  const counts = R_BUCKETS.map(() => 0);
  for (const t of trades) {
    const r = resultR(t);
    const i = R_BUCKETS.findIndex((b) =>
      r <= 0 ? r > b.min && r <= b.max : r >= b.min && r < b.max,
    );
    counts[i === -1 ? (r <= 0 ? 0 : R_BUCKETS.length - 1) : i] += 1;
  }
  return counts;
}

export type WeekStats = {
  index: number;
  days: number;
  trades: number;
  wins: number;
  total: number;
  /** First and last date of this week that fall in the month (day of month). */
  from: number;
  to: number;
};

/** One row per calendar week of the month: trading days, trades and the total. */
export function weeksOf(grid: Date[], days: Map<string, DayStats>, month: number): WeekStats[] {
  const weeks: WeekStats[] = [];
  for (let w = 0; w < grid.length / 7; w++) {
    const inside = grid.slice(w * 7, w * 7 + 7).filter((d) => d.getMonth() === month);
    const week: WeekStats = {
      index: w + 1,
      days: 0,
      trades: 0,
      wins: 0,
      total: 0,
      from: inside[0]?.getDate() ?? 0,
      to: inside.at(-1)?.getDate() ?? 0,
    };
    for (const date of inside) {
      const d = days.get(dayKey(date.getTime()));
      if (!d) continue;
      week.days += 1;
      week.trades += d.trades;
      week.wins += d.wins;
      week.total += d.total;
    }
    weeks.push(week);
  }
  return weeks;
}

/**
 * How strong a day's colour is, GitHub-style: 0 = no result, 1-4 = small to
 * biggest, compared with the month's biggest day (win OR loss). So +$500 is
 * a deep green next to a light +$30, and −$450 a deep red next to −$54.
 */
export function heatLevel(total: number, maxAbs: number): 0 | 1 | 2 | 3 | 4 {
  if (total === 0 || maxAbs <= 0) return 0;
  return Math.max(1, Math.min(4, Math.ceil((Math.abs(total) / maxAbs) * 4))) as 1 | 2 | 3 | 4;
}

/** "+$12.30", "−0.4%", "+1.25R". */
export function formatIn(value: number, unit: Unit): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (unit === "R") return `${sign}${abs.toFixed(2)}R`;
  if (unit === "%") return `${sign}${abs.toFixed(2)}%`;
  return `${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
