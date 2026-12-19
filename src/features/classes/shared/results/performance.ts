/**
 * How students do over time: every trade of every assignment, past and
 * current, filtered by student, strategy and period. No screen here; see
 * performance-page.tsx.
 *
 * Only trades made for an assignment are here: those have rules to be judged
 * by. Each is judged by the rules it was made under, not by today's.
 */
import {
  progressOf,
  type Assignment,
  type CheckedTrade,
  type MentorClass,
  type Student,
} from "../rules/class-rules";
import { dateIn } from "../rules/class-time";
import { levelAt, standingMove, type LevelAt } from "../rules/levels";
import { dayOrder, nthText } from "./day-order";
import type { ClassGroup } from "./mentor-dashboard";
import { TRADES_TO_COMPARE } from "./student-focus";
import { resultR } from "../rules/trade-rules";

/** What the mentor narrowed the page to. */
export type Filter = {
  /** null is everyone, every strategy, all time. */
  studentId: string | null;
  strategy: string | null;
  days: number | null;
  /** One bar for each; left out, weeks, or months when there are many weeks. */
  by?: Span;
};

/** The figures shown for any pile of trades: all of them, one strategy, or one student. */
export type Stats = {
  trades: number;
  wins: number;
  /** Trades that broke no rule. */
  kept: number;
  /** Average result in R; null when no trade had a stop loss to measure by. */
  averageR: number | null;
};

/** What one bar of the charts covers. */
export type Span = "day" | "week" | "month";

/** One bar of the charts. */
export type Period = {
  /** Its first day. */
  from: string;
  clean: number;
  broken: number;
  /** Everything made or lost up to its end, in R. */
  runningR: number;
  /** The trades in it, so its bar can list them. */
  trades: Judged[];
};

/** Is a student keeping the rules more often than before? */
export type Change = "better" | "steady" | "slipping" | "tooFew";

/** A trade with the assignment whose rules judged it. */
export type JudgedTrade = { trade: CheckedTrade; task: Assignment };

/** Everything on the progress page. */
export type Performance = {
  all: Stats;
  /** Every trade behind the numbers, oldest first. */
  trades: Judged[];
  by: Span;
  periods: Period[];
  /** Earlier bars left out, because more would be too thin to read. Their results still count in runningR. */
  hidden: number;
  strategies: ({ name: string } & Stats)[];
  students: ({ student: Student; cls: MentorClass; change: Change } & Stats)[];
};

/** With whose trade it is and in which class, so it can be put in piles by either. */
export type Judged = JudgedTrade & { student: Student; cls: MentorClass };

const DAY = 86_400_000;
/** The newest bars that fit on one chart. */
const MOST_BARS: Record<Span, number> = { day: 31, week: 26, month: 36 };
/** With more weeks than this, months read better. */
const MOST_WEEKS = 16;
/** A smaller move than this, in percentage points, counts as steady. */
const REAL_CHANGE = 10;

/** Trades a student tagged with no strategy. */
export const NO_STRATEGY = "No strategy named";
/** Trades without a strategy get a pile of their own instead of vanishing from the table. */
const strategyOf = (t: CheckedTrade) => t.strategy ?? NO_STRATEGY;

/** Where each student of a class is on the mentor's path. Empty when there are no levels. */
export function studentLevels(group: ClassGroup, now: number): Map<string, LevelAt> {
  if (group.cls.levels.length === 0) return new Map();
  const judged = byStudent(
    judgedTrades(group, now).sort((x, y) => x.trade.closedAt - y.trade.closedAt),
  );
  return new Map(
    group.students.map((s) => [
      s.id,
      levelAt(
        group.cls.levels,
        (judged.get(s) ?? []).map((j) => j.trade),
        standingMove(group.cls.levels, group.cls.moves, s.id),
      ),
    ]),
  );
}

/**
 * Each trade once: under the assignment it was made for, or without one (the
 * example class) under the one that was the newest when it closed.
 * Answers on a past chart stay out: nobody had to wait, or risk anything, to give them.
 */
function judgedTrades({ cls, students }: ClassGroup, now: number): Judged[] {
  return cls.assignments.flatMap((task, i) => {
    if (task.chart) return [];
    // A chart has its own answers, so it never takes a live trade from the assignment before it.
    const newer = cls.assignments.slice(0, i).filter((a) => !a.chart);
    return students.flatMap((student) => {
      const own = student.trades.filter(
        (t) => t.taskId === task.id || (!t.taskId && !newer.some((a) => t.closedAt >= a.startsAt)),
      );
      return progressOf({ ...student, trades: own }, task, now).trades.map((trade) => ({
        student,
        cls,
        trade,
        task,
      }));
    });
  });
}

/** One student's finished trades, the oldest first. The same verdicts as everywhere else. */
export const tradesOfStudent = (group: ClassGroup, studentId: string, now: number): JudgedTrade[] =>
  judgedTrades(
    { cls: group.cls, students: group.students.filter((s) => s.id === studentId) },
    now,
  ).sort((x, y) => x.trade.closedAt - y.trade.closedAt);

/** Sorted into piles once: searching every trade again for each student or week took seconds. */
function pilesBy<Key>(judged: Judged[], keyOf: (j: Judged) => Key): Map<Key, Judged[]> {
  const piles = new Map<Key, Judged[]>();
  for (const j of judged) {
    const key = keyOf(j);
    const pile = piles.get(key);
    if (pile) pile.push(j);
    else piles.set(key, [j]);
  }
  return piles;
}
const byStudent = (judged: Judged[]) => pilesBy(judged, (j) => j.student);

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);
const isClean = (j: Judged) => j.trade.breaks.length === 0;
/**
 * Results in R. Trades without a stop loss are left out: there is nothing to compare them
 * with.
 */
const inR = (judged: Judged[]) => judged.map((j) => resultR(j.trade)).filter((r) => r !== null);

/** Works out the figures of one pile. */
export function statsOf(judged: Judged[]): Stats {
  const results = inR(judged);
  return {
    trades: judged.length,
    wins: judged.filter((j) => j.trade.resultPct > 0).length,
    kept: judged.filter(isClean).length,
    averageR: results.length > 0 ? sum(results) / results.length : null,
  };
}

/** The later half of their trades against the earlier half. `judged` is oldest first. */
function changeOf(judged: Judged[]): Change {
  if (judged.length < TRADES_TO_COMPARE) return "tooFew";
  const half = Math.floor(judged.length / 2);
  const rate = (part: Judged[]) => (part.filter(isClean).length / part.length) * 100;
  const moved = rate(judged.slice(half)) - rate(judged.slice(0, half));
  return moved >= REAL_CHANGE ? "better" : moved <= -REAL_CHANGE ? "slipping" : "steady";
}

/** "2026-12-18" */
const isoDate = (t: number) => new Date(t).toISOString().slice(0, 10);
/** The Monday of a date's week. */
const mondayOf = (date: string) => {
  const t = Date.parse(date);
  const daysSinceMonday = (new Date(t).getUTCDay() + 6) % 7;
  return isoDate(t - daysSinceMonday * DAY);
};
const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
const nextMonth = (first: string) => {
  const d = new Date(first);
  return isoDate(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
};

const daysLater = (days: number) => (from: string) => isoDate(Date.parse(from) + days * DAY);
/** How each kind of bar finds its first day, and the first day of the one after it. */
const SPANS: Record<Span, { start: (date: string) => string; next: (from: string) => string }> = {
  day: { start: (date) => date, next: daysLater(1) },
  week: { start: mondayOf, next: daysLater(7) },
  month: { start: firstOfMonth, next: nextMonth },
};

/** Every day, week or month from the first trade to today, the quiet ones included. */
function periodsOf(
  judged: Judged[],
  now: number,
  zone: string,
  wanted?: Span,
): Pick<Performance, "by" | "periods" | "hidden"> {
  if (judged.length === 0) return { by: wanted ?? "week", periods: [], hidden: 0 };
  const first = dateIn(judged[0].trade.closedAt, zone);
  const today = dateIn(now, zone);
  const weeks = (Date.parse(mondayOf(today)) - Date.parse(mondayOf(first))) / (7 * DAY) + 1;
  const by = wanted ?? (weeks <= MOST_WEEKS ? "week" : "month");
  const { start, next } = SPANS[by];

  // Each trade's date is worked out once: that is the slow part.
  const piles = pilesBy(judged, (j) => start(dateIn(j.trade.closedAt, zone)));
  const periods: Period[] = [];
  let runningR = 0;
  for (let from = start(first); from <= today; from = next(from)) {
    const mine = piles.get(from) ?? [];
    const clean = mine.filter(isClean).length;
    runningR += sum(inR(mine));
    periods.push({ from, clean, broken: mine.length - clean, runningR, trades: mine });
  }
  const newest = periods.slice(-MOST_BARS[by]);
  return { by, periods: newest, hidden: periods.length - newest.length };
}

/**
 * The trades of the student and strategy picked that closed from `from` up to (not
 * including) `to`, oldest first. Analytics uses it for the period before the one shown.
 */
export function judgedBetween(
  groups: ClassGroup[],
  filter: Pick<Filter, "studentId" | "strategy">,
  from: number,
  to: number,
  now: number,
): Judged[] {
  return groups
    .flatMap((g) => judgedTrades(g, now))
    .filter(
      ({ student, trade }) =>
        trade.closedAt >= from &&
        trade.closedAt < to &&
        (filter.studentId === null || student.id === filter.studentId) &&
        (filter.strategy === null || strategyOf(trade) === filter.strategy),
    )
    .sort((x, y) => x.trade.closedAt - y.trade.closedAt);
}

/** `zone` is the mentor's own: it decides which week a trade falls in. */
export function performanceOf(
  groups: ClassGroup[],
  filter: Filter,
  now: number,
  zone: string,
): Performance {
  const since = filter.days === null ? -Infinity : now - filter.days * DAY;
  const judged = judgedBetween(groups, filter, since, Infinity, now);

  const piles = byStudent(judged);
  const names = [...new Set(judged.map((j) => strategyOf(j.trade)))];
  return {
    all: statsOf(judged),
    trades: judged,
    ...periodsOf(judged, now, zone, filter.by),
    strategies: names
      .map((name) => ({ name, ...statsOf(judged.filter((j) => strategyOf(j.trade) === name)) }))
      .sort((x, y) => y.trades - x.trades),
    students: groups
      .flatMap(({ cls, students }) =>
        students.map((student) => {
          const own = (piles.get(student) ?? []).filter((j) => j.cls === cls);
          return { student, cls, change: changeOf(own), ...statsOf(own) };
        }),
      )
      .filter((row) => row.trades > 0)
      .sort((x, y) => y.kept / y.trades - x.kept / x.trades || y.trades - x.trades),
  };
}

/** A day's later trades share one pile: past this there are too few of each to say anything. */
const LAST_OWN_PLACE = 5;

/**
 * How their 1st, 2nd, 3rd trade of a day turn out. `judged` may be filtered; the
 * place of a trade still counts every trade the student took that day.
 */
export function byDayOrder(groups: ClassGroup[], judged: Judged[]): ({ name: string } & Stats)[] {
  const places = new Map(
    groups.map(({ cls, students }) => [
      cls,
      new Map(
        students.map((s) => [s, dayOrder([...s.trades, ...(s.open ?? [])], cls.timeZone)] as const),
      ),
    ]),
  );
  const piles = pilesBy(judged, (j) =>
    Math.min(LAST_OWN_PLACE + 1, places.get(j.cls)?.get(j.student)?.get(j.trade.id)?.nth ?? 1),
  );
  return [...piles]
    .sort(([x], [y]) => x - y)
    .map(([nth, pile]) => ({
      name: nth > LAST_OWN_PLACE ? `${nthText(nth)} and later` : `${nthText(nth)} trade`,
      ...statsOf(pile),
    }));
}

/** Every strategy students have used, for the filter. */
export const strategiesUsed = (groups: ClassGroup[]): string[] =>
  [
    ...new Set(
      groups.flatMap((g) =>
        g.students.flatMap((s) =>
          [...s.trades, ...(s.answers ?? []).filter((a) => a.trade)].map(
            (t) => t.strategy ?? NO_STRATEGY,
          ),
        ),
      ),
    ),
  ].sort();
