"use client";
/**
 * Every call to the class tables, in one place.
 *
 * Reading goes straight to the tables, where row-level security gives a mentor
 * their own classes and students, and a student only their own row. Changing
 * anything goes through a database function that checks who is asking; the
 * tables refuse every direct write. So nothing here is a protection: someone
 * who calls the database without Jaguar meets the same rules.
 *
 * Answers are untrusted until joining.ts has read them, and errors become plain
 * words here, so no screen ever shows a database message.
 */
import type { Spot } from "@/features/charting/chart-pins";
import type { EntryType } from "@/features/trade/paper-engine";
import { supabase } from "@/lib/supabase";
import type { Assignment, MentorClass } from "../rules/class-rules";
import { deviceTimeZone } from "../rules/class-time";
import {
  askFrom,
  emptyBook,
  putRows,
  readTasks,
  settingsOfTask,
  TRADES_PAGE,
  type ClassTrade,
  type TradeBook,
} from "./class-trades";
import type { Invite } from "./invites";
import {
  isLink,
  readCard,
  readJoined,
  readMembers,
  settingsOf,
  type ClassCard,
  type JoinedClass,
  type Member,
} from "./joining";
import type { LevelMove } from "../rules/levels";
import { readMentor, registerProblem, type MentorMe, type Registration } from "./mentors";
import { putReplies, readReviews, type ReplyAnswer, type Talk } from "./talk";

/** A failed call whose message was written for the person at the screen. */
class ServerProblem extends Error {}

/** What to show for any error. Others may hold technical details, so they get a general line. */
export const wordsOf = (e: unknown) =>
  e instanceof ServerProblem ? e.message : "Something went wrong. Please try again.";

/** The database's own messages (raise exception in the migration), in the mentor's words. */
const problemFor = (message: string) =>
  /check this setting/.test(message)
    ? "Something in the class or its assignment needs another look before students can see it."
    : /too many classes/.test(message)
      ? "You have reached the most classes for one mentor."
      : /too many assignments/.test(message)
        ? "This class has reached the most assignments. Copy the class to start a new group."
        : /register first/.test(message)
          ? "Register as a mentor first. It takes two minutes."
          : "Jaguar couldn't reach the class. Check your connection and try again.";

/**
 * Runs one of the database's functions. Every failure leaves here as a ServerProblem in plain
 * words.
 */
export async function call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const sb = supabase();
  if (!sb) throw new ServerProblem("You need an account for this.");
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new ServerProblem(problemFor(error.message));
  return data;
}

/** Supabase gives at most this many rows for one question; more come page by page. */
const PAGE = 1000;

/** `order` must name each row exactly once, or a row could slip between two pages. */
async function everyRow(table: string, columns: string, order: string[]): Promise<unknown[]> {
  const sb = supabase();
  if (!sb) return [];
  const rows: unknown[] = [];
  for (;;) {
    let query = sb.from(table).select(columns);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(rows.length, rows.length + PAGE - 1);
    if (error) throw new ServerProblem(problemFor(error.message));
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// --------------------------------------------------------------- the mentor --

/** A class as the database has it. */
export type OpenClass = { settings: unknown; showsPhoto: boolean };

/** The mentor's classes that students can join, by id. */
export async function openClasses(): Promise<Map<string, OpenClass>> {
  const rows = await everyRow("classes", "id, settings, photo_at", ["id"]);
  return new Map(
    (rows as { id: string; settings: unknown; photo_at: string | null }[]).map((r) => [
      r.id,
      { settings: r.settings, showsPhoto: r.photo_at !== null },
    ]),
  );
}

/** Everyone this person may see: their students, and their own rows as a student. */
export const allMembers = async (): Promise<Member[]> =>
  readMembers(
    await everyRow(
      "class_members",
      "class_id, student, name, status, asked_at, level_id, level_at, photo_at",
      ["class_id", "student"],
    ),
  );

/** Makes the class in the database, or updates its settings. The database checks every one. */
export const saveClass = (cls: MentorClass) =>
  call("class_save", { class: cls.id, new_settings: settingsOf(cls) });

/**
 * Makes a link and a code and ends the ones before. The database keeps hashes,
 * so this answer is the only time they can be read: keep it (invites.ts).
 */
export async function newInvite(classId: string): Promise<Invite> {
  const rows = (await call("class_new_invite", { class: classId })) as Partial<Invite>[] | null;
  const made = rows?.[0];
  if (!made || !isLink(made.link) || typeof made.code !== "string")
    throw new ServerProblem("The invite couldn't be made. Please try again.");
  return { link: made.link, code: made.code, madeAt: Date.now() };
}

/**
 * Lets a student in, or refuses them. Refusing one who is in removes them.
 * Gives back a problem in words, or null.
 */
export async function decide(classId: string, student: string, letIn: boolean) {
  const answer = await call("class_decide", { class: classId, who: student, let_in: letIn });
  if (answer === "starter")
    return "You have 5 students, the most for a starter mentor. They stay on the waiting list until you are verified.";
  if (answer === "full")
    return "The class is full. Raise the number of students in Class settings.";
  return answer === "ok" ? null : "They are no longer waiting.";
}

/** Gives the class an assignment. The same one twice is fine; one that was sent never changes. */
export const sendTask = (classId: string, task: Assignment) =>
  call("class_task_add", { class: classId, task: task.id, new_settings: settingsOfTask(task) });

/** Only before it starts. */
export const cancelSentTask = (classId: string, taskId: string) =>
  call("class_task_cancel", { class: classId, task: taskId });

/** Tells the database where the mentor put a student; without a move, that they took it back. */
export const sendMove = (classId: string, student: string, move: LevelMove | undefined) =>
  call("class_place", {
    class: classId,
    who: student,
    level: move?.to ?? null,
    placed: move ? new Date(move.at).toISOString() : null,
  });

/** How many wrong codes were typed for this class in the last day. */
export async function wrongCodes(classId: string): Promise<number> {
  const n = await call("class_wrong_codes", { class: classId });
  return typeof n === "number" ? n : 0;
}

// ---------------------------------------------------------------- both sides --

/** The mentor gets every assignment; a student gets those that have started. */
export const tasksOf = async (classId: string, zone: string): Promise<Assignment[]> =>
  readTasks(await call("class_tasks_read", { class: classId }), zone);

/** By person and class, so someone who logs in after another never sees their trades. */
const books = new Map<string, TradeBook>();
/** A safety stop: more pages than any class can fill in one look. */
const MOST_PAGES = 2000;

/** Every trade of the class for its mentor, and for a student their own. */
export async function tradesOf(me: string, classId: string): Promise<ClassTrade[]> {
  const key = `${me} ${classId}`;
  const book = books.get(key) ?? emptyBook();
  books.set(key, book);
  const now = Date.now();
  const start = askFrom(book, now);
  let from = start.from;
  for (let page = 0; page < MOST_PAGES; page++) {
    const rows = await call("class_trades_read", {
      class: classId,
      ...(from && { since: from.since, after_id: from.afterId }),
    });
    const next = putRows(book, rows);
    if (next) from = book.from = next;
    if (!Array.isArray(rows) || rows.length < TRADES_PAGE) break;
  }
  if (start.again) book.recheckedAt = now;
  return [...book.trades.values()];
}

/** Show my profile photo in this class, or stop. */
export const showPhoto = (classId: string, show: boolean) =>
  call("class_show_photo", { class: classId, show });

// ---------------------------------------------------- what the mentor wrote --

/** The most replies the database gives for one question. */
const REPLIES_PAGE = 1000;
/** Asked again each time, for a change that was still being saved during the last look. */
const OVERLAP_MS = 60_000;
/** Where to look for news when a class has more replies than fit in one answer. */
const RECENT_MS = 30 * 86_400_000;

/** What changed in a class's replies and "seen" marks, on top of what is known. */
export async function readTalk(classId: string, known: Talk): Promise<Talk> {
  const changes = [
    ...known.replies.flatMap((r) => [r.madeAt, r.seenAt ?? 0]),
    ...known.reviewed.values(),
  ];
  const isFirst = changes.length === 0;
  const newest = changes.reduce((a, b) => Math.max(a, b), 0);
  const since = (at: number) => ({ class: classId, since: new Date(at).toISOString() });
  const from = isFirst ? { class: classId } : since(newest - OVERLAP_MS);
  const [rows, marks] = await Promise.all([
    call("class_replies_read", from),
    call("class_reviews_read", from),
  ]);
  let replies = putReplies(known.replies, rows);
  // The answer starts with the oldest, so a full one can miss the news: ask for that too.
  if (Array.isArray(rows) && rows.length >= REPLIES_PAGE)
    replies = putReplies(replies, await call("class_replies_read", since(Date.now() - RECENT_MS)));
  return { replies, reviewed: new Map([...known.reviewed, ...readReviews(marks)]) };
}

const REPLY_PROBLEMS = new Map<unknown, string>([
  ["text", "That can't be sent. Use plain words, without web addresses."],
  ["full", "This trade has 20 replies, the most there can be."],
  ["gone", "This student is no longer in the class."],
  ["odd", "That spot on the chart can't be used. Pick it again, or send without it."],
]);
/** The mentor writes on a trade, about one spot on its chart if they picked one. Gives back a problem in words, or null. */
export async function sendReply(
  trade: string,
  words: string,
  spot: Spot | null,
): Promise<string | null> {
  const answer = await call("class_reply_send", {
    trade,
    words,
    spot_at: spot && new Date(spot.at).toISOString(),
    spot_price: spot && spot.price,
  });
  return answer === "ok"
    ? null
    : (REPLY_PROBLEMS.get(answer) ?? "That didn't work. Please try again.");
}

const GONE = "Your mentor took this back.";
/** The mentor takes a reply back. One that is already gone is fine. */
export const removeReply = async (reply: string) => {
  await call("class_reply_remove", { reply });
  return null;
};
/** The student read a reply, and may answer it. */
export const answerReply = async (reply: string, word: ReplyAnswer | null) =>
  (await call("class_reply_seen", { reply, my_answer: word })) === true ? null : GONE;
/** "Your mentor saw this." */
export const markSeen = async (classId: string, trades: string[]) => {
  await call("class_trades_review", { class: classId, trades });
  return null;
};

// ------------------------------------------------------ registering to teach --

/** This person's own registration; null when they never registered. */
export const myRegistration = async (): Promise<MentorMe | null> =>
  readMentor(await call("mentor_me"));

/** Gives back a problem in words, or null. */
export const registerMentor = async (answers: Registration) =>
  registerProblem(await call("mentor_register", { answers }));

// -------------------------------------------------------------- the student --

/** Reports the mentor of a class to Jaguar. The mentor is never told. */
export async function reportMentor(classId: string, reason: string, words: string) {
  const answer = await call("class_report", { class: classId, reason, words });
  if (answer === "ok") return null;
  return answer === "today"
    ? "You sent five reports today, the most in a day. We will read them."
    : "That can't be sent. Shorten it, and use plain text.";
}

/**
 * The class behind a link; null when it ended, was replaced or never existed.
 * The three look the same on purpose, so a guess learns nothing.
 */
export const lookAt = async (link: string): Promise<ClassCard | null> =>
  isLink(link) ? readCard(await call("class_look", { link }), deviceTimeZone()) : null;

/** Gives back one word: joinProblem in joining.ts turns it into a sentence. */
export const askToJoin = (link: string, code: string, name: string) =>
  call("class_join", { link, code, my_name: name });

/** The classes this person is in or waiting for, as a student. */
export const joinedClasses = async (): Promise<JoinedClass[]> =>
  readJoined(await call("class_mine"), deviceTimeZone());

/** Their trades stay with the class: they are part of its record. They can ask to join again. */
export const leaveClass = (classId: string) => call("class_leave", { class: classId });

/**
 * Tells the class about a trade that opened for an assignment. One word back; what
 * it means is in trade-report.ts. `risk` is the money at the stop.
 */
export const tellOpened = (t: {
  task: string;
  account: string;
  trade: string;
  market: string;
  way: "buy" | "sell";
  setup: string | null;
  entry: number;
  stop: number;
  target: number | null;
  risk: number;
  balance: number;
  opened: string;
  replies: string[];
  /** Market, limit or stop; null for a trade from before that was recorded. */
  kind: EntryType | null;
}) => call("class_trade_open", t);

/** And how it ended, once. `result` is the money won or lost. */
export const tellClosed = (t: {
  account: string;
  trade: string;
  exit_price: number;
  result: number;
  closed: string;
}) => call("class_trade_close", t);
