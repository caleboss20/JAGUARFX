/**
 * Mentor classes: the types and how students are doing, with no screen and no
 * storage.
 *
 * A mentor has a class; the class has assignments ("5 trades on EUR/USD, 1%
 * risk at most, by Friday"); each student's class trades are checked against
 * the current one. The rules for trades are in trade-rules.ts. Saved classes are
 * read in read-classes.ts; the form a mentor types into is class-form.ts.
 */
import { isOffered, marketInfo } from "@/features/market/symbols";
import { tradeOf, type ChartAnswer, type ChartMoment } from "./chart-task";
import { hasLink } from "./class-text";
import { isClockTime, type Lessons } from "./class-time";
import { isLanguage } from "./languages";
import { levelProblem, type Level, type LevelMove } from "./levels";
import { questionProblem } from "./questions";
import {
  BREAK_TEXT,
  brokeStrict,
  ruleBreaks,
  ruleProblems,
  type Break,
  type Problems,
  type StudentTrade,
  type TradeRules,
} from "./trade-rules";

/**
 * Classes show only while developing: students can't join until the database
 * tables and their privacy rules are approved. Then this becomes `true`.
 */
export const CLASSES_READY = process.env.NODE_ENV !== "production";

/** "Any market" in an assignment. */
export const ANY_MARKET = "any";

export type Assignment = {
  id: string;
  title: string;
  /** A market from symbols.ts, or ANY_MARKET. */
  symbol: string;
  /** How many trades finish it. */
  trades: number;
  /** When the mentor made it. */
  createdAt: number;
  /** It counts from here; later than `createdAt` when it was prepared ahead. */
  startsAt: number;
  dueAt: number;
  /** What students answer before each trade: the class's, as they were then. */
  questions: string[];
  /** One past moment everyone trades (chart-task.ts); null means live trades. */
  chart: ChartMoment | null;
  /** Its own rules: they start as the class's, and later changes there don't reach it. */
} & TradeRules;

/** Everything the mentor decides about a class; all of it can be changed later. */
export type ClassDraft = {
  name: string;
  /** The name students see, so they know whose class they are joining. */
  mentorName: string;
  about: string;
  /** A code from languages.ts. */
  language: string;
  /** The markets taught, from symbols.ts; empty means all of them. */
  markets: string[];
  /** What the class calls its setups; students tag each trade with one. */
  strategies: string[];
  /** The mentor's checklist: answered before each trade. */
  questions: string[];
  levels: Level[];
  startingBalance: number;
  lessons: Lessons;
  /** The mentor says yes to each student before they are in. */
  approveStudents: boolean;
  maxStudents: number;
  /** How long an invite code works, in days; null is "until I change it". */
  inviteDays: number | null;
} & TradeRules;
export type MentorClass = ClassDraft & {
  id: string;
  /** The secret part of the invite link. Empty in classes made before links existed. */
  linkToken: string;
  /** What students type after opening the link: they need both to get in. */
  code: string;
  /** When the link and code were made: its days count from here. */
  codeMadeAt: number;
  createdAt: number;
  /** The latest start first. Some may be still to come: see currentTask in task-dates.ts. */
  assignments: Assignment[];
  /** Students the mentor put on a level by hand, oldest first. */
  moves: LevelMove[];
};
export type Student = {
  id: string;
  name: string;
  /** A picture in public/ (the example class); without one, their initials show. */
  photo?: string;
  trades: StudentTrade[];
  /** What they did on the mentor's charts. */
  answers?: ChartAnswer[];
};

/** What a class can be set to: wide, but enough to catch a slip of the finger. */
export const LIMITS = {
  name: { min: 2, max: 40 },
  about: { min: 0, max: 240 },
  title: { min: 2, max: 60 },
  strategies: { min: 0, max: 8 },
  strategy: { min: 2, max: 30 },
  balance: { min: 100, max: 10_000_000 },
  trades: { min: 1, max: 100 },
  students: { min: 1, max: 500 },
} as const;

const within = (n: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(n) && n >= min && n <= max;

/** How long an invite code can work. Shorter is safer: a link that leaks stops by itself. */
export const INVITE_DAYS = [7, 30, 90, null] as const;

const DAY = 86_400_000;
/** The last moment a code works, or null when it never ends. */
export const inviteEndsAt = (c: Pick<MentorClass, "codeMadeAt" | "inviteDays">) =>
  c.inviteDays === null ? null : c.codeMadeAt + c.inviteDays * DAY;

const wholeWithin = (n: number, range: { min: number; max: number }) =>
  Number.isInteger(n) && within(n, range);
const NO_LINKS = "Leave web addresses out. Students see this before they know you.";
export function classProblems(d: ClassDraft): Problems<ClassDraft> {
  const out: Problems<ClassDraft> = ruleProblems(d);
  for (const key of ["name", "mentorName"] as const) {
    if (!within(d[key].length, LIMITS.name)) out[key] = "Use 2 to 40 letters.";
    else if (hasLink(d[key])) out[key] = NO_LINKS;
  }
  if (!within(d.about.length, LIMITS.about)) out.about = "Use 240 letters at most.";
  else if (hasLink(d.about)) out.about = NO_LINKS;
  if (!within(d.strategies.length, LIMITS.strategies)) out.strategies = "Use 8 at most.";
  else if (!d.strategies.every((s) => within(s.length, LIMITS.strategy)))
    out.strategies = "Use 2 to 30 letters for each.";
  else if (d.strategies.some(hasLink)) out.strategies = NO_LINKS;
  const questions = questionProblem(d.questions);
  if (questions) out.questions = questions;
  const levels = levelProblem(d.levels);
  if (levels) out.levels = levels;
  if (!isLanguage(d.language)) out.language = "Pick a language.";
  if (!d.markets.every(isOffered)) out.markets = "Pick from the list.";
  if (!within(d.startingBalance, LIMITS.balance))
    out.startingBalance = "Between $100 and $10,000,000.";
  if (d.lessons.days.length > 0 && !isClockTime(d.lessons.time))
    out.lessons = "Pick the time lessons start.";
  if (!wholeWithin(d.maxStudents, LIMITS.students)) out.maxStudents = "A whole number, 1 to 500.";
  if (!(INVITE_DAYS as readonly (number | null)[]).includes(d.inviteDays))
    out.inviteDays = "Pick from the list.";
  return out;
}

/** What the mentor fills in. */
export type AssignmentDraft = Omit<Assignment, "id" | "createdAt">;

export function assignmentProblems(d: AssignmentDraft, now: number): Problems<AssignmentDraft> {
  const out: Problems<AssignmentDraft> = ruleProblems(d);
  if (!within(d.title.length, LIMITS.title)) out.title = "Use 2 to 60 letters.";
  if (!wholeWithin(d.trades, LIMITS.trades)) out.trades = "A whole number, 1 to 100.";
  if (!(d.startsAt >= now)) out.startsAt = "Pick today or a later day.";
  if (!(d.dueAt > now)) out.dueAt = "Pick a day that hasn't passed.";
  else if (d.dueAt <= d.startsAt) out.dueAt = "Pick a day after it starts.";
  const questions = questionProblem(d.questions);
  if (questions) out.questions = questions;
  if (d.chart && d.symbol === ANY_MARKET) out.symbol = "Pick a market for the chart.";
  return out;
}

/** No 0/O, 1/I/L: a code is read out loud and typed on a phone. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** "K7QM-4TXW", from random bytes (one byte per letter). */
export function makeCode(bytes: Uint8Array): string {
  const letters = Array.from(
    bytes.slice(0, CODE_LENGTH),
    (b) => CODE_LETTERS[b % CODE_LETTERS.length],
  ).join("");
  return `${letters.slice(0, CODE_LENGTH / 2)}-${letters.slice(CODE_LENGTH / 2)}`;
}

/** 16 random bytes have more forms than anyone could ever try. */
export const LINK_BYTES = 16;

/** The link's secret as 32 letters and digits that are safe in a web address. */
export const makeLinkToken = (bytes: Uint8Array): string =>
  Array.from(bytes.slice(0, LINK_BYTES), (b) => b.toString(16).padStart(2, "0")).join("");

// ---------------------------------------------------------------- checking --

export type CheckedTrade = StudentTrade & { breaks: Break[] };

export type Standing = "look" | "missed" | "idle" | "going" | "done";
export const STANDING_TEXT: Record<Standing, string> = {
  look: "Broke a rule",
  missed: "Ran out of time",
  idle: "Not started",
  going: "In progress",
  done: "Finished",
};
/** Who a mentor should see first. */
const STANDING_ORDER: Standing[] = ["look", "missed", "idle", "going", "done"];
/** The ones worth a message from the mentor. */
export const needsMentor = (s: Standing) => s === "look" || s === "missed";

export type Progress = {
  student: Student;
  /** Trades that count towards the assignment (the right market, in time). */
  counted: number;
  trades: CheckedTrade[];
  standing: Standing;
  /** What they did on the chart, for a chart assignment. */
  answer?: ChartAnswer;
};

/** On a chart there is one answer: a trade, or staying out. Either one finishes it. */
function chartProgress(student: Student, a: Assignment, chart: ChartMoment, now: number): Progress {
  const answer = student.answers?.find((x) => x.taskId === a.id && x.answeredAt <= a.dueAt);
  const trade = answer ? tradeOf(chart, a.symbol, answer) : null;
  const trades = trade ? [{ ...trade, breaks: ruleBreaks([trade], a).get(trade)! }] : [];
  const standing: Standing = !answer
    ? now > a.dueAt
      ? "missed"
      : "idle"
    : trades.some((t) => t.breaks.length)
      ? "look"
      : "done";
  return { student, counted: answer ? 1 : 0, trades, standing, answer };
}

/** One student against one assignment. Trades outside its dates aren't part of it. */
export function progressOf(student: Student, a: Assignment, now: number): Progress {
  if (a.chart) return chartProgress(student, a, a.chart, now);
  const inTime = student.trades.filter((t) => t.closedAt >= a.startsAt && t.closedAt <= a.dueAt);
  const broken = ruleBreaks(inTime, a);
  const trades: CheckedTrade[] = inTime.map((t) => ({
    ...t,
    breaks: [
      ...(a.symbol !== ANY_MARKET && t.symbol !== a.symbol ? (["market"] as const) : []),
      ...broken.get(t)!,
    ],
  }));
  // Another market is another exercise, so it never counts, nor does a broken rule they
  // had to follow; for the rest the mentor decides.
  const counted = trades.filter((t) =>
    a.countBroken
      ? !t.breaks.includes("market") && !brokeStrict(t.breaks, a)
      : t.breaks.length === 0,
  ).length;
  const standing: Standing = trades.some((t) => t.breaks.length)
    ? "look"
    : counted >= a.trades
      ? "done"
      : now > a.dueAt
        ? "missed"
        : trades.length === 0
          ? "idle"
          : "going";
  return { student, counted, trades, standing };
}

const brokenTrades = (p: Progress) => p.trades.filter((t) => t.breaks.length > 0).length;

/** The whole class, the ones who need the mentor first; more broken trades, higher up. */
export function classProgress(students: Student[], a: Assignment, now: number): Progress[] {
  return students
    .map((s) => progressOf(s, a, now))
    .sort(
      (x, y) =>
        STANDING_ORDER.indexOf(x.standing) - STANDING_ORDER.indexOf(y.standing) ||
        brokenTrades(y) - brokenTrades(x) ||
        x.student.name.localeCompare(y.student.name),
    );
}

/** How many students made each mistake, the most common first. */
export function classMistakes(progress: Progress[]): { kind: Break; students: number }[] {
  return (Object.keys(BREAK_TEXT) as Break[])
    .map((kind) => ({
      kind,
      students: progress.filter((p) => p.trades.some((t) => t.breaks.includes(kind))).length,
    }))
    .filter((m) => m.students > 0)
    .sort((x, y) => y.students - x.students);
}

/** "EUR/USD", or "Any market". */
export const marketName = (symbol: string) =>
  symbol === ANY_MARKET ? "Any market" : (marketInfo(symbol)?.displayName ?? symbol);
