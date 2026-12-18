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
import { supabase } from "@/lib/supabase";
import type { MentorClass } from "./class-rules";
import { deviceTimeZone } from "./class-time";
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

/** A failed call whose message was written for the person at the screen. */
class ServerProblem extends Error {}

/** What to show for any error. Others may hold technical details, so they get a general line. */
export const wordsOf = (e: unknown) =>
  e instanceof ServerProblem ? e.message : "Something went wrong. Please try again.";

/** The database's own messages (raise exception in the migration), in the mentor's words. */
const problemFor = (message: string) =>
  /check this setting/.test(message)
    ? "Something in Class settings needs another look before students can join."
    : /too many classes/.test(message)
      ? "You have reached the most classes for one mentor."
      : "Jaguar couldn't reach the class. Check your connection and try again.";

async function call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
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

/** The mentor's classes that students can join: their settings as the database has them, by id. */
export async function openClasses(): Promise<Map<string, unknown>> {
  const rows = await everyRow("classes", "id, settings", ["id"]);
  return new Map((rows as { id: string; settings: unknown }[]).map((r) => [r.id, r.settings]));
}

/** Everyone this person may see: their students, and their own rows as a student. */
export const allMembers = async (): Promise<Member[]> =>
  readMembers(
    await everyRow("class_members", "class_id, student, name, status, asked_at", [
      "class_id",
      "student",
    ]),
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
  if (answer === "full")
    return "The class is full. Raise the number of students in Class settings.";
  return answer === "ok" ? null : "They are no longer waiting.";
}

/** How many wrong codes were typed for this class in the last day. */
export async function wrongCodes(classId: string): Promise<number> {
  const n = await call("class_wrong_codes", { class: classId });
  return typeof n === "number" ? n : 0;
}

// -------------------------------------------------------------- the student --

/**
 * The class behind a link; null when it ended, was replaced or never existed.
 * The three look the same on purpose, so a guess learns nothing.
 */
export const lookAt = async (link: string): Promise<ClassCard | null> =>
  isLink(link) ? readCard(await call("class_look", { link }), deviceTimeZone()) : null;

/** Gives back one word: joinProblem in joining.ts turns it into a sentence. */
export const askToJoin = (link: string, code: string, name: string) =>
  call("class_join", { link, code, my_name: name });

export const joinedClasses = async (): Promise<JoinedClass[]> =>
  readJoined(await call("class_mine"), deviceTimeZone());

export const leaveClass = (classId: string) => call("class_leave", { class: classId });
