/**
 * Mentor classes: the types and the rules, with no screen and no storage.
 *
 * A mentor has a class; the class has assignments ("5 trades on EUR/USD, 1%
 * risk at most, by Friday"); each student's class trades are checked against
 * the current one. Only what can be read off a trade is judged: its market,
 * its risk and when it closed. Saved values are read with suspicion
 * (readClasses), like everything else in localStorage.
 */
import { marketInfo } from "@/features/market/symbols";
import { asList, parseStored } from "@/lib/stored";

/**
 * Classes show only while developing: students can't join until the database
 * tables and their privacy rules are approved. Then this becomes `true`.
 */
export const CLASSES_READY = process.env.NODE_ENV !== "production";

/** "Any market" in an assignment. */
export const ANY_MARKET = "any";

/** Most to risk on one trade, in % of the balance; null is the mentor's "no limit". */
export type RiskLimit = number | null;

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
};
export type MentorClass = {
  id: string;
  name: string;
  startingBalance: number;
  maxRiskPct: RiskLimit;
  /** What students type, or what the invite link carries. */
  code: string;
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
  title: { min: 2, max: 60 },
  balance: { min: 100, max: 10_000_000 },
  risk: { min: 0.1, max: 100 },
  trades: { min: 1, max: 100 },
} as const;

const within = (n: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(n) && n >= min && n <= max;

const RISK_PROBLEM = "Between 0.1% and 100%, or empty for no limit.";

/** The risk box as typed: empty means no limit. */
export const riskFromText = (text: string): RiskLimit => (text.trim() ? Number(text) : null);

/** "1% risk at most", or "no risk limit". */
export const riskText = (limit: RiskLimit) =>
  limit === null ? "no risk limit" : `${limit}% risk at most`;

export type ClassDraft = { name: string; startingBalance: number; maxRiskPct: RiskLimit };
export type Problems<T> = Partial<Record<keyof T, string>>;

export function classProblems(d: ClassDraft): Problems<ClassDraft> {
  const out: Problems<ClassDraft> = {};
  if (!within(d.name.trim().length, LIMITS.name)) out.name = "Use 2 to 40 letters.";
  if (!within(d.startingBalance, LIMITS.balance))
    out.startingBalance = "Between $100 and $10,000,000.";
  if (d.maxRiskPct !== null && !within(d.maxRiskPct, LIMITS.risk)) out.maxRiskPct = RISK_PROBLEM;
  return out;
}

export type AssignmentDraft = Omit<Assignment, "id" | "createdAt">;

export function assignmentProblems(d: AssignmentDraft, now: number): Problems<AssignmentDraft> {
  const out: Problems<AssignmentDraft> = {};
  if (!within(d.title.trim().length, LIMITS.title)) out.title = "Use 2 to 60 letters.";
  if (!Number.isInteger(d.trades) || !within(d.trades, LIMITS.trades))
    out.trades = "A whole number, 1 to 100.";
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

/** The last moment of a day picked in a date box ("2026-12-25"), in local time; NaN if unreadable. */
export function endOfDay(date: string): number {
  return new Date(`${date}T23:59:59`).getTime();
}

// ---------------------------------------------------------------- checking --

export type Break = "risk" | "market";
export const BREAK_TEXT: Record<Break, string> = {
  risk: "Risked too much",
  market: "Traded another market",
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

/** One student against one assignment. Trades outside its dates aren't part of it. */
export function progressOf(student: Student, a: Assignment, now: number): Progress {
  const trades = student.trades
    .filter((t) => t.closedAt >= a.createdAt && t.closedAt <= a.dueAt)
    .map((t) => {
      const breaks: Break[] = [];
      if (a.maxRiskPct !== null && t.riskPct > a.maxRiskPct) breaks.push("risk");
      if (a.symbol !== ANY_MARKET && t.symbol !== a.symbol) breaks.push("market");
      return { ...t, breaks };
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

// ----------------------------------------------------------------- reading --

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const isRiskLimit = (v: unknown): v is RiskLimit => v === null || isNumber(v);

/** Saved classes that make sense; anything damaged is left out, never a crash. */
export function readClasses(raw: string): MentorClass[] {
  return asList<MentorClass>(parseStored<unknown[]>(raw, []))
    .filter(
      (c) =>
        [c.id, c.name, c.code].every(isText) &&
        [c.startingBalance, c.createdAt].every(isNumber) &&
        isRiskLimit(c.maxRiskPct),
    )
    .map((c) => ({
      ...c,
      assignments: asList<Assignment>(c.assignments).filter(
        (a) =>
          [a.id, a.title, a.symbol].every(isText) &&
          [a.trades, a.createdAt, a.dueAt].every(isNumber) &&
          isRiskLimit(a.maxRiskPct),
      ),
    }));
}
