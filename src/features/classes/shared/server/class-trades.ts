/**
 * Assignments and trades as the database hands them over, made safe to use. No
 * screen and no network here, so every case can be tested; class-server.ts
 * makes the calls.
 *
 * A trade's numbers come from the student's browser. What Jaguar's own server
 * says about it comes along as `record` (see class_trade_standing in the
 * migration); one that doesn't match never counts (progressOf in class-rules.ts).
 */
import { asList, asRecord } from "@/lib/stored";
import type { Assignment, MentorClass, Student } from "../rules/class-rules";
import type { Member } from "./joining";
import { standingMove, type Level, type LevelMove } from "../rules/levels";
import { readAssignment } from "../rules/read-classes";
import { newestFirst } from "../rules/task-dates";
import {
  ORDER_TYPES,
  TRADE_RECORDS,
  type OpenTrade,
  type StudentTrade,
  type TradePrices,
  type TradeRecord,
} from "../rules/trade-rules";

/** One row from the database. Nothing about it is trusted until it has been read here. */
type Row = Record<string, unknown>;

// -------------------------------------------------------------- assignments --

/** What the database keeps of an assignment. Its id and the moment it was made are columns. */
export function settingsOfTask(task: Assignment): Omit<Assignment, "id" | "createdAt"> {
  const settings: Partial<Assignment> = { ...task };
  delete settings.id;
  delete settings.createdAt;
  // Left out when it isn't set, as before the rule existed: the database compares an
  // assignment sent again with the first one, and refuses any difference.
  if (!settings.orderTypes) delete settings.orderTypes;
  return settings as Omit<Assignment, "id" | "createdAt">;
}

/** `zone` is the class's, for an assignment with a damaged one. */
export const readTasks = (rows: unknown, zone: string): Assignment[] =>
  newestFirst(
    asList<Row>(rows).flatMap((r) => {
      const settings = asRecord<Row>(r.settings);
      const made = Date.parse(String(r.made_at));
      const task = settings && readAssignment({ ...settings, id: r.id, createdAt: made }, zone);
      return task ? [task] : [];
    }),
  );

/**
 * What to send so the database has the mentor's assignments. One that started
 * stays there for good, because trades belong to it. A past chart can't be sent
 * yet: its hidden candles need a design of their own.
 */
export function tasksToSend(mine: Assignment[], theirs: Assignment[], now: number) {
  const has = new Set(theirs.map((t) => t.id));
  const wanted = new Set(mine.map((t) => t.id));
  return {
    add: mine.filter((t) => !t.chart && !has.has(t.id)),
    cancel: theirs.filter((t) => t.startsAt > now && !wanted.has(t.id)),
  };
}

// ------------------------------------------------------------------- trades --

/** A trade of a class, with whose it is. `trade` is null while it is still open. */
export type ClassTrade = {
  id: string;
  student: string;
  trade: StudentTrade | null;
  /** The trade while it runs; gone once it has closed. */
  open?: OpenTrade;
};

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Enough digits for any limit, and short enough to read: 1.0000000002% is 1%. */
const round = (n: number) => Math.round(n * 100) / 100;
/** A number to show, or null when there is none. */
const orNull = (v: unknown) => (isNumber(v) ? round(v) : null);

const isPrice = (v: unknown): v is number => isNumber(v) && v > 0;
/** The prices to draw it with; without an entry there is nothing to draw. */
const pricesOf = (r: Row): TradePrices | undefined =>
  isPrice(r.entry)
    ? {
        entry: r.entry,
        stop: isPrice(r.stop) ? r.stop : null,
        target: isPrice(r.target) ? r.target : null,
        exit: isPrice(r.exit) ? r.exit : null,
      }
    : undefined;

/** null for a row that can't be read, so one odd row never hides the others. */
function readTrade(r: Row): ClassTrade | null {
  if (typeof r.id !== "string" || typeof r.student !== "string") return null;
  if (typeof r.symbol !== "string" || (r.side !== "buy" && r.side !== "sell")) return null;
  const openedAt = Date.parse(String(r.opened_at));
  if (!Number.isFinite(openedAt)) return null;
  const who = { id: r.id, student: r.student };
  const opened: OpenTrade = {
    id: r.id,
    taskId: typeof r.task_id === "string" ? r.task_id : undefined,
    symbol: r.symbol,
    side: r.side,
    orderType: ORDER_TYPES.find((type) => type === r.order_type),
    strategy: typeof r.strategy === "string" ? r.strategy : null,
    openedAt,
    riskPct: orNull(r.risk_pct),
    reward: orNull(r.reward),
    replies: asRepliesList(r.replies),
    prices: pricesOf(r),
  };
  if (r.closed_at === null) return { ...who, trade: null, open: opened };
  const closedAt = Date.parse(String(r.closed_at));
  if (!Number.isFinite(closedAt) || !isNumber(r.result_pct)) return null;
  return {
    ...who,
    trade: {
      ...opened,
      closedAt,
      resultPct: round(r.result_pct),
      record: TRADE_RECORDS.includes(r.standing as TradeRecord)
        ? (r.standing as TradeRecord)
        : "checking",
    },
  };
}
/** Keeps its place for an answer that isn't text, so each stays beside its own question. */
const asRepliesList = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : "")) : [];

/**
 * What was read of one class so far. A class of 500 makes thousands of trades, so
 * the app keeps them and asks only for what changed since.
 */
export type TradeBook = {
  trades: Map<string, ClassTrade>;
  /** Where the next question starts: the last row's own words, because a Date would lose digits. */
  from: { since: string; afterId: string | null } | null;
  /** When the last day was asked for again. */
  recheckedAt: number;
};
/** Before the first question, which then asks for everything. */
export const emptyBook = (): TradeBook => ({ trades: new Map(), from: null, recheckedAt: 0 });

/** Rows in one answer; fewer means it was the last (`page` in class_trades_read). */
export const TRADES_PAGE = 500;

const DAY = 86_400_000;
/** Jaguar's verdict comes some minutes after a trade closes and doesn't change its row. */
const RECHECK_EVERY_MS = 5 * 60_000;

/** Where to start asking: usually after the last row, and now and then the whole last day again. */
export function askFrom(book: TradeBook, now: number): { from: TradeBook["from"]; again: boolean } {
  if (!book.from) return { from: null, again: true };
  if (now - book.recheckedAt < RECHECK_EVERY_MS) return { from: book.from, again: false };
  const dayAgo = new Date(now - DAY).toISOString();
  return Date.parse(book.from.since) < now - DAY
    ? { from: book.from, again: true }
    : { from: { since: dayAgo, afterId: null }, again: true };
}

/** Puts one answer in the book, and says where the next question starts. */
export function putRows(book: TradeBook, rows: unknown): TradeBook["from"] {
  const list = asList<Row>(rows);
  for (const row of list) {
    const read = readTrade(row);
    if (read) book.trades.set(read.id, read);
  }
  const last = list.at(-1);
  return last && typeof last.changed_at === "string" && typeof last.id === "string"
    ? { since: last.changed_at, afterId: last.id }
    : null;
}

/** The students who are in, each with their finished trades and those still running. */
export function studentsOf(classId: string, members: Member[], trades: ClassTrade[]): Student[] {
  const byStudent = new Map<string, { trades: StudentTrade[]; open: OpenTrade[] }>();
  for (const { student, trade, open } of trades) {
    const own = byStudent.get(student) ?? { trades: [], open: [] };
    byStudent.set(student, own);
    if (trade) own.trades.push(trade);
    else if (open) own.open.push(open);
  }
  return members
    .filter((m) => m.classId === classId && m.status === "in")
    .map((m) => ({ id: m.id, name: m.name, photo: m.photo, trades: [], ...byStudent.get(m.id) }));
}

// ------------------------------------------------------------------- levels --

/** The database turns a moment ahead of its clock into its own, so allow for a device's clock. */
const SAME_MOMENT_MS = 10 * 60_000;

/** The placings the database doesn't have yet. `move` undefined takes one away. */
export function movesToSend(
  cls: Pick<MentorClass, "id" | "levels" | "moves">,
  members: Member[],
): { student: string; move: LevelMove | undefined }[] {
  return members
    .filter((m) => m.classId === cls.id && m.status === "in")
    .flatMap((m) => {
      const move = standingMove(cls.levels, cls.moves, m.id);
      const same =
        move && m.placed
          ? move.to === m.placed.to && Math.abs(move.at - m.placed.at) < SAME_MOMENT_MS
          : !move && !m.placed;
      return same ? [] : [{ student: m.id, move }];
    });
}

/** The one move a student's own page needs. */
export const moveOf = (levels: Level[], me: string, placed: Member["placed"]): LevelMove[] =>
  placed && (placed.to === null || levels.some((l) => l.id === placed.to))
    ? [{ studentId: me, ...placed }]
    : [];
