/**
 * Mentor classes: the types and the rules, with no screen and no storage.
 *
 * A mentor has a class; the class has assignments ("5 trades on EUR/USD, 1%
 * risk at most, by Friday"); each student's class trades are checked against
 * the current one. Only what can be read off a trade is judged: its market,
 * its risk, its result and when it closed. Saved classes are read in
 * read-classes.ts; the form a mentor types into is class-form.ts.
 */
import { isOffered, marketInfo } from "@/features/market/symbols";
import { hasLink, typedNumber } from "./class-text";
import { dateIn, isClockTime, isTimeZone, type Lessons } from "./class-time";
import { isLanguage } from "./languages";

/**
 * Classes show only while developing: students can't join until the database
 * tables and their privacy rules are approved. Then this becomes `true`.
 */
export const CLASSES_READY = process.env.NODE_ENV !== "production";

/** "Any market" in an assignment. */
export const ANY_MARKET = "any";

/** Most to risk on one trade, in % of the balance; null is the mentor's "no limit". */
export type RiskLimit = number | null;

/** Limits that count over a day, and whose midnight ends it. null is "no limit". */
export type DayLimits = {
  maxTradesPerDay: number | null;
  /** Most to lose in one day, in % of the balance. */
  maxDailyLossPct: RiskLimit;
  timeZone: string;
};

export type Assignment = {
  id: string;
  title: string;
  /** A market from symbols.ts, or ANY_MARKET. */
  symbol: string;
  /** How many trades finish it. */
  trades: number;
  maxRiskPct: RiskLimit;
  createdAt: number;
  dueAt: number;
} & DayLimits;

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
  startingBalance: number;
  maxRiskPct: RiskLimit;
  lessons: Lessons;
  /** The mentor says yes to each student before they are in. */
  approveStudents: boolean;
  maxStudents: number;
  /** How long an invite code works, in days; null is "until I change it". */
  inviteDays: number | null;
} & DayLimits;
export type MentorClass = ClassDraft & {
  id: string;
  /** What students type, or what the invite link carries. */
  code: string;
  /** When the code was made: its days count from here. */
  codeMadeAt: number;
  createdAt: number;
  /** Newest first: the first one is the current assignment. */
  assignments: Assignment[];
};
export type StudentTrade = {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  riskPct: number;
  resultR: number;
  closedAt: number;
};
export type Student = {
  id: string;
  name: string;
  /** A picture in public/ (the example class); without one, their initials show. */
  photo?: string;
  trades: StudentTrade[];
};

/** What a class can be set to: wide, but enough to catch a slip of the finger. */
export const LIMITS = {
  name: { min: 2, max: 40 },
  about: { min: 0, max: 240 },
  title: { min: 2, max: 60 },
  balance: { min: 100, max: 10_000_000 },
  risk: { min: 0.1, max: 100 },
  trades: { min: 1, max: 100 },
  students: { min: 1, max: 500 },
} as const;

const within = (n: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(n) && n >= min && n <= max;

const RISK_PROBLEM = "Between 0.1% and 100%, or empty for no limit.";

/** A limit box as typed: empty means no limit. */
export const limitFromText = (text: string): number | null =>
  text.trim() ? typedNumber(text) : null;

/** "up to 1% risk a trade", or "no risk limit". */
export const riskText = (limit: RiskLimit) =>
  limit === null ? "no risk limit" : `up to ${limit}% risk a trade`;

/** How long an invite code can work. Shorter is safer: a link that leaks stops by itself. */
export const INVITE_DAYS = [7, 30, 90, null] as const;

const DAY = 86_400_000;
/** The last moment a code works, or null when it never ends. */
export const inviteEndsAt = (c: Pick<MentorClass, "codeMadeAt" | "inviteDays">) =>
  c.inviteDays === null ? null : c.codeMadeAt + c.inviteDays * DAY;

const wholeWithin = (n: number, range: { min: number; max: number }) =>
  Number.isInteger(n) && within(n, range);
const NO_LINKS = "Leave web addresses out. Students see this before they know you.";
export type Problems<T> = Partial<Record<keyof T, string>>;

export function classProblems(d: ClassDraft): Problems<ClassDraft> {
  const out: Problems<ClassDraft> = {};
  for (const key of ["name", "mentorName"] as const) {
    if (!within(d[key].length, LIMITS.name)) out[key] = "Use 2 to 40 letters.";
    else if (hasLink(d[key])) out[key] = NO_LINKS;
  }
  if (!within(d.about.length, LIMITS.about)) out.about = "Use 240 letters at most.";
  else if (hasLink(d.about)) out.about = NO_LINKS;
  if (!isLanguage(d.language)) out.language = "Pick a language.";
  if (!d.markets.every(isOffered)) out.markets = "Pick from the list.";
  if (!within(d.startingBalance, LIMITS.balance))
    out.startingBalance = "Between $100 and $10,000,000.";
  for (const key of ["maxRiskPct", "maxDailyLossPct"] as const) {
    const limit = d[key];
    if (limit !== null && !within(limit, LIMITS.risk)) out[key] = RISK_PROBLEM;
  }
  if (d.maxTradesPerDay !== null && !wholeWithin(d.maxTradesPerDay, LIMITS.trades))
    out.maxTradesPerDay = "A whole number, 1 to 100, or empty for no limit.";
  if (!isTimeZone(d.timeZone)) out.timeZone = "Pick a time zone.";
  if (d.lessons.days.length > 0 && !isClockTime(d.lessons.time))
    out.lessons = "Pick the time lessons start.";
  if (!wholeWithin(d.maxStudents, LIMITS.students)) out.maxStudents = "A whole number, 1 to 500.";
  if (!(INVITE_DAYS as readonly (number | null)[]).includes(d.inviteDays))
    out.inviteDays = "Pick from the list.";
  return out;
}

/** Limits that work against each other. Advice only: the mentor may mean it. */
export function limitAdvice(d: Pick<ClassDraft, "maxRiskPct" | "maxDailyLossPct">): string | null {
  if (d.maxRiskPct === null || d.maxDailyLossPct === null || d.maxRiskPct <= d.maxDailyLossPct)
    return null;
  return `One full loss at ${d.maxRiskPct}% would already pass the ${d.maxDailyLossPct}% daily limit.`;
}

/** What the mentor fills in; the day limits are copied from the class when it is set. */
export type AssignmentDraft = Omit<Assignment, "id" | "createdAt" | keyof DayLimits>;

export function assignmentProblems(d: AssignmentDraft, now: number): Problems<AssignmentDraft> {
  const out: Problems<AssignmentDraft> = {};
  if (!within(d.title.length, LIMITS.title)) out.title = "Use 2 to 60 letters.";
  if (!wholeWithin(d.trades, LIMITS.trades)) out.trades = "A whole number, 1 to 100.";
  if (d.maxRiskPct !== null && !within(d.maxRiskPct, LIMITS.risk)) out.maxRiskPct = RISK_PROBLEM;
  if (!(d.dueAt > now)) out.dueAt = "Pick a day that hasn't passed.";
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

// ---------------------------------------------------------------- checking --

export type Break = "risk" | "market" | "tooMany" | "dayLoss";
export const BREAK_TEXT: Record<Break, string> = {
  risk: "Risked too much",
  market: "Traded another market",
  tooMany: "Too many trades in a day",
  dayLoss: "Lost too much in a day",
};
export type CheckedTrade = StudentTrade & { breaks: Break[] };

export type Standing = "look" | "missed" | "idle" | "going" | "done";
export const STANDING_TEXT: Record<Standing, string> = {
  look: "Broke a limit",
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
};

/** Adding percentages leaves dust such as 2.0000000000000004, which must not break a 2% limit. */
const DUST = 1e-9;

/**
 * The trades that broke a limit counted over a day, by the class's clock. A
 * trade belongs to the day it closed, when its result is known. Once the day
 * is past a limit, every later trade that day breaks it too.
 */
function dayBreaks(trades: StudentTrade[], a: DayLimits): Map<StudentTrade, Break[]> {
  const days = new Map<string, { count: number; resultPct: number }>();
  const out = new Map<StudentTrade, Break[]>();
  for (const t of [...trades].sort((x, y) => x.closedAt - y.closedAt)) {
    const date = dateIn(t.closedAt, a.timeZone);
    const day = days.get(date) ?? { count: 0, resultPct: 0 };
    day.count += 1;
    day.resultPct += t.riskPct * t.resultR;
    days.set(date, day);
    const breaks: Break[] = [];
    if (a.maxTradesPerDay !== null && day.count > a.maxTradesPerDay) breaks.push("tooMany");
    if (a.maxDailyLossPct !== null && -day.resultPct > a.maxDailyLossPct + DUST)
      breaks.push("dayLoss");
    out.set(t, breaks);
  }
  return out;
}

/** One student against one assignment. Trades outside its dates aren't part of it. */
export function progressOf(student: Student, a: Assignment, now: number): Progress {
  const inTime = student.trades.filter((t) => t.closedAt >= a.createdAt && t.closedAt <= a.dueAt);
  const byDay = dayBreaks(inTime, a);
  const trades = inTime.map((t) => {
    const breaks: Break[] = [];
    if (a.maxRiskPct !== null && t.riskPct > a.maxRiskPct) breaks.push("risk");
    if (a.symbol !== ANY_MARKET && t.symbol !== a.symbol) breaks.push("market");
    return { ...t, breaks: [...breaks, ...byDay.get(t)!] };
  });
  const counted = trades.filter((t) => !t.breaks.includes("market")).length;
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
