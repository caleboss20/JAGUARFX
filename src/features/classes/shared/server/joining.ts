/**
 * Joining a class, without the screens or the network, so all of it can be
 * tested: reading the database's answers safely, and saying them in plain words.
 *
 * The rules themselves (who may join, how many wrong codes, when a class is
 * full) are NOT here. They are in the database
 * (supabase/migrations/20261218150000_class_joining.sql), where nobody can skip
 * them by changing what runs in their browser.
 *
 * The other files: class-server.ts makes the calls, use-members.ts keeps the
 * mentor's list fresh, components/join-page.tsx is the student's page.
 */
import { asList, asRecord } from "@/lib/stored";
import type { ClassDraft, MentorClass } from "../rules/class-rules";
import { photoOf, readPhoto } from "./faces";
import { readStanding, type Standing } from "./mentors";
import { readSettings } from "../rules/read-classes";

const MEMBER_STATUSES = ["waiting", "in", "refused", "left"] as const;
/**
 * Where a student stands. "refused" also covers someone the mentor removed: they
 * can't ask again, but the mentor can still let them in.
 */
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

/** A row of class_members: somebody's place in one class. */
export type Member = {
  classId: string;
  id: string;
  /** The name they chose for this class. */
  name: string;
  status: MemberStatus;
  askedAt: number;
  /** The address of their picture, if they chose to show it here. */
  photo?: string;
  /** The level the mentor put them on by hand; `to` null is "finished them all". */
  placed: { to: string | null; at: number } | null;
};

/** A class as its link shows it. `status` is null for someone who never asked to join. */
export type ClassCard = {
  settings: ClassDraft;
  isMine: boolean;
  status: MemberStatus | null;
  teacher: Standing;
};
/** A class from the student's side. There is no word of the other students in it. */
export type JoinedClass = {
  id: string;
  status: MemberStatus;
  settings: ClassDraft;
  mentorPhoto?: string;
  teacher: Standing;
};

/** The secret part of a link, as the database makes it: 16 random bytes written as 32 characters. */
export const isLink = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{32}$/.test(v);

/**
 * The secret part of whatever a student pasted: the whole address, the address
 * inside a message, or the secret alone. null when there is none.
 */
export const findLink = (text: string): string | null =>
  /(?<![0-9a-z])[0-9a-f]{32}(?![0-9a-z])/.exec(text.toLowerCase())?.[0] ?? null;

/** Why a pasted text isn't a link. Mixing up the link and the code is the likely mistake. */
export const linkProblem = (text: string): string =>
  /^[a-z0-9]{4}[- ]?[a-z0-9]{4}$/i.test(text.trim())
    ? "That looks like the code. Paste the link first, then type the code on the next page."
    : "That isn't a Jaguar invite link. Copy the whole link from your mentor's message.";

/** Is it one of the words above? */
const isStatus = (v: unknown): v is MemberStatus => MEMBER_STATUSES.includes(v as MemberStatus);

/**
 * Rows are checked one by one, so a single odd one never hides the rest. Names
 * were typed by strangers: always show them as text.
 */
export const readMembers = (rows: unknown): Member[] =>
  asList<Record<string, unknown>>(rows).flatMap((r) => {
    const askedAt = Date.parse(String(r.asked_at));
    return typeof r.class_id === "string" &&
      typeof r.student === "string" &&
      typeof r.name === "string" &&
      isStatus(r.status) &&
      Number.isFinite(askedAt)
      ? [
          {
            classId: r.class_id,
            id: r.student,
            name: r.name,
            status: r.status,
            askedAt,
            photo: photoOf(r.student, r.photo_at),
            placed: readPlaced(r),
          },
        ]
      : [];
  });

/**
 * A level given by hand is known by its time; `level_id` may well be empty ("finished them
 * all").
 */
function readPlaced(r: Record<string, unknown>): Member["placed"] {
  const at = Date.parse(String(r.level_at));
  return Number.isFinite(at)
    ? { to: typeof r.level_id === "string" ? r.level_id : null, at }
    : null;
}

/** null when the link doesn't work. `zone` is for a class with a damaged time zone. */
export function readCard(v: unknown, zone: string): ClassCard | null {
  const saved = asRecord<Record<string, unknown>>(v);
  const settings = saved && readSettings(saved.card, zone);
  if (!settings) return null;
  return {
    settings,
    isMine: saved.mine === true,
    status: isStatus(saved.status) ? saved.status : null,
    teacher: readStanding(saved.teacher),
  };
}

/** The classes someone is in, or waiting for. */
export const readJoined = (rows: unknown, zone: string): JoinedClass[] =>
  asList<Record<string, unknown>>(rows).flatMap((r) => {
    const settings = readSettings(r.card, zone);
    return typeof r.class_id === "string" && isStatus(r.status) && settings
      ? [
          {
            id: r.class_id,
            status: r.status,
            settings,
            mentorPhoto: readPhoto(r.photo),
            teacher: readStanding(r.teacher),
          },
        ]
      : [];
  });

/**
 * The one-word answers of class_join, for a student who could not join. A Map,
 * because looking up an odd word in a plain object can find something built in.
 */
const REFUSALS = new Map<unknown, string>(
  Object.entries({
    wrong: "That code isn't right. Check it with your mentor.",
    locked: "Too many wrong codes. Wait an hour, then try again.",
    full: "This class is full. Ask your mentor to make room.",
    ended: "This invite has ended. Ask your mentor for a new link and code.",
    name: "Use a name of 2 to 40 letters, without web addresses.",
    own: "This is your own class.",
  }),
);
/** null when they are now waiting or in, or were refused before: the page shows that itself. */
export const joinProblem = (answer: unknown): string | null =>
  isStatus(answer) ? null : (REFUSALS.get(answer) ?? "That didn't work. Please try again.");

/**
 * The settings the database keeps with the class. Assignments and levels given by
 * hand go there by calls of their own (class-trades.ts). The database refuses any setting it doesn't
 * know: a new setting needs a migration before it can be sent.
 */
export function settingsOf(cls: MentorClass): ClassDraft {
  const settings: Partial<MentorClass> = { ...cls };
  delete settings.id;
  delete settings.createdAt;
  delete settings.assignments;
  delete settings.moves;
  return settings as ClassDraft;
}

/** Turns every object into a sorted list, because the database keeps keys in an order of its own. */
function inOrder(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(inOrder);
  const record = asRecord<Record<string, unknown>>(v);
  if (!record) return v;
  return Object.keys(record)
    .sort()
    .map((key) => [key, inOrder(record[key])]);
}
/** Whether the database's copy is up to date. */
export const sameSettings = (a: unknown, b: unknown) =>
  JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));
