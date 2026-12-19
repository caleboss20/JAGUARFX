/**
 * The mentor's Analytics page (the founder, 19 Dec 2026: "deep details into student
 * performance and growth, together or single students"). No screen here; see
 * mentor/components/performance-page.tsx. One student's growth is student-focus.ts. Built on performance.ts, so every trade is
 * judged by the rules of the assignment it was made for, exactly as elsewhere.
 *
 *   change      the period shown against the same length of time just before it
 *   breakdowns  which rules break most; results by market, session, weekday
 *   table       one row per student, to sort like a spreadsheet, and as a CSV file
 *
 * Small numbers are flagged (`isThin`): a rate from a handful of trades is luck as
 * often as it is skill, and the page says so instead of letting it look certain.
 */
import { dateIn } from "../rules/class-time";
import { marketName, type MentorClass, type Student } from "../rules/class-rules";
import { BREAK_TEXT, type Break } from "../rules/trade-rules";
import type { ClassGroup } from "./mentor-dashboard";
import { judgedBetween, statsOf, type Filter, type Judged, type Stats } from "./performance";
import { sessionText } from "./trade-facts";

const DAY = 86_400_000;
/** Fewer trades than this and a rate is mostly chance. */
export const THIN_TRADES = 10;

export const isThin = (trades: number) => trades < THIN_TRADES;

/** A share as a whole percentage, or null when there is nothing to share out. */
export const rate = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

/** One line of a breakdown: a name and the figures of its trades. */
export type Slice = { name: string } & Stats;

export type StudentRow = {
  student: Student;
  cls: MentorClass;
  stats: Stats;
  /** Their rate of kept rules in the period before, or null when there is none to compare. */
  keptBefore: number | null;
  /** When their latest trade of any period closed; null if never. */
  lastActive: number | null;
};

export type Analytics = {
  now: Stats;
  /** The same figures for the period just before; null for "all time". */
  before: Stats | null;
  /** Students with at least one trade in each. */
  active: { now: number; before: number | null };
  /** Each rule by how often it broke, the most first. */
  broken: { kind: Break; name: string; count: number }[];
  byMarket: Slice[];
  bySession: Slice[];
  byWeekday: Slice[];
  /** Market, limit and stop orders; older trades are "Not recorded". */
  byOrder: Slice[];
  table: StudentRow[];
};

/** Puts trades in piles by a name and works out each pile, the busiest first. */
function slices(judged: Judged[], nameOf: (j: Judged) => string): Slice[] {
  const piles = new Map<string, Judged[]>();
  for (const j of judged) {
    const name = nameOf(j);
    piles.set(name, [...(piles.get(name) ?? []), j]);
  }
  return [...piles]
    .map(([name, pile]) => ({ name, ...statsOf(pile) }))
    .sort((x, y) => y.trades - x.trades || x.name.localeCompare(y.name));
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** The weekday in the class's own time zone, where the trade's day really was. */
const weekdayOf = (j: Judged) => {
  const day = new Date(`${dateIn(j.trade.openedAt, j.cls.timeZone)}T12:00:00Z`).getUTCDay();
  return WEEKDAYS[(day + 6) % 7];
};

const activeIn = (judged: Judged[]) => new Set(judged.map((j) => j.student.id)).size;

/**
 * Everything on the page. `filter.days` null is all time, which has no period before
 * it to compare with.
 */
export function analyticsOf(groups: ClassGroup[], filter: Filter, now: number): Analytics {
  const since = filter.days === null ? -Infinity : now - filter.days * DAY;
  const current = judgedBetween(groups, filter, since, Infinity, now);
  const earlier =
    filter.days === null
      ? null
      : judgedBetween(groups, filter, since - filter.days * DAY, since, now);
  // Last active looks at every trade, whatever the period: a quiet month is the point.
  const ever = judgedBetween(groups, { ...filter, strategy: null }, -Infinity, Infinity, now);

  const counts = new Map<Break, number>();
  for (const j of current) for (const b of j.trade.breaks) counts.set(b, (counts.get(b) ?? 0) + 1);

  const key = (cls: MentorClass, student: Student) => `${cls.id} ${student.id}`;
  const pileOf = (judged: Judged[]) => {
    const piles = new Map<string, Judged[]>();
    for (const j of judged) {
      const k = key(j.cls, j.student);
      piles.set(k, [...(piles.get(k) ?? []), j]);
    }
    return piles;
  };
  const nowPiles = pileOf(current);
  const beforePiles = earlier && pileOf(earlier);
  const lastOf = new Map<string, number>();
  for (const j of ever) lastOf.set(key(j.cls, j.student), j.trade.closedAt);

  const table = groups
    .flatMap(({ cls, students }) =>
      students
        .filter((s) => filter.studentId === null || s.id === filter.studentId)
        .map((student): StudentRow => {
          const k = key(cls, student);
          const prev = beforePiles?.get(k) ?? [];
          return {
            student,
            cls,
            stats: statsOf(nowPiles.get(k) ?? []),
            keptBefore: rate(statsOf(prev).kept, prev.length),
            lastActive: lastOf.get(k) ?? null,
          };
        }),
    )
    .sort(
      (x, y) => y.stats.trades - x.stats.trades || x.student.name.localeCompare(y.student.name),
    );

  return {
    now: statsOf(current),
    before: earlier && statsOf(earlier),
    active: { now: activeIn(current), before: earlier && activeIn(earlier) },
    broken: [...counts]
      .map(([kind, count]) => ({ kind, name: BREAK_TEXT[kind], count }))
      .sort((x, y) => y.count - x.count),
    byMarket: slices(current, (j) => marketName(j.trade.symbol)),
    bySession: slices(current, (j) => sessionText(j.trade.openedAt)),
    byWeekday: slices(current, weekdayOf),
    byOrder: slices(current, (j) =>
      j.trade.orderType
        ? `${j.trade.orderType[0].toUpperCase()}${j.trade.orderType.slice(1)} order`
        : "Not recorded",
    ),
    table,
  };
}

/**
 * A spreadsheet cell. Names come from students, so a value a spreadsheet would run as a
 * formula (=, +, -, @ first) gets a ' in front: opening the file must never run anything.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The student table as a CSV file, the way it is on screen. */
export function tableCsv(rows: StudentRow[], zone: string): string {
  const head = [
    "Student",
    "Class",
    "Trades",
    "Kept every rule",
    "Broke a rule",
    "Kept %",
    "Kept % before",
    "Won %",
    "Average R",
    "Last active",
  ];
  const lines = rows.map(({ student, cls, stats, keptBefore, lastActive }) =>
    [
      student.name,
      cls.name,
      stats.trades,
      stats.kept,
      stats.trades - stats.kept,
      rate(stats.kept, stats.trades),
      keptBefore,
      rate(stats.wins, stats.trades),
      stats.averageR === null ? null : Math.round(stats.averageR * 100) / 100,
      lastActive === null ? null : dateIn(lastActive, zone),
    ]
      .map(csvCell)
      .join(","),
  );
  return [head.map(csvCell).join(","), ...lines].join("\r\n");
}
