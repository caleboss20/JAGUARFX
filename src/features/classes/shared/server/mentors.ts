/**
 * Who teaches, as the database says it: the answers a mentor registers with, and
 * whether Jaguar checked who they are. No screen and no network here.
 *
 * "Verified" means "this is who they say they are", never "a good trader". Nobody can
 * set it for themselves: it isn't one of the answers, and the table is closed
 * (migrations/20261219160000_class_trust.sql).
 */
import { asList, asRecord } from "@/lib/stored";
import { cleanText, hasLink } from "../rules/class-text";

const STANDINGS = ["starter", "verified", "stopped"] as const;
export type Standing = (typeof STANDINGS)[number];
/** An odd answer counts as not checked: never claim more than we know. */
export const readStanding = (v: unknown): Standing => STANDINGS.find((s) => s === v) ?? "starter";

/** What a student reads about the person teaching. */
export const STANDING_TEXT: Record<Standing, string> = {
  starter: "Jaguar hasn't checked who this mentor is yet. Never send money or a password.",
  verified: "Verified: Jaguar checked that this mentor is who they say they are.",
  stopped: "Jaguar stopped this mentor from teaching. Your own trades and journal stay yours.",
};

/** The choices, as the database spells them, and the words on screen. */
export const YEARS = {
  "under 1": "Less than a year",
  "1 to 2": "1 to 2 years",
  "3 to 5": "3 to 5 years",
  "over 5": "More than 5 years",
} as const;
export const STUDENTS = {
  none: "None yet",
  "1 to 10": "1 to 10",
  "11 to 50": "11 to 50",
  "over 50": "More than 50",
} as const;
export const SERVICES = {
  telegram: "Telegram",
  x: "X",
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
} as const;

type Channel = { on: keyof typeof SERVICES; name: string };
export type Registration = {
  name: string;
  /** Empty for someone who teaches alone. */
  academy: string;
  channels: Channel[];
  /** Empty until chosen. */
  trading: keyof typeof YEARS | "";
  teaching: keyof typeof YEARS | "";
  students: keyof typeof STUDENTS | "";
  style: string;
};
export const EMPTY_REGISTRATION: Registration = {
  name: "",
  academy: "",
  channels: [{ on: "telegram", name: "" }],
  trading: "",
  teaching: "",
  students: "",
  style: "",
};

export type MentorMe = {
  standing: Standing;
  about: Registration;
  /** To put in the bio of a channel, so we can see it is theirs. */
  proof: string;
};

/** The name in "@name", "t.me/name" or "https://youtube.com/@name". */
export const channelName = (typed: string) =>
  (typed.trim().split(/[?#]/)[0].replace(/\/+$/, "").split("/").at(-1) ?? "").replace(/^@/, "");

/** The answers as they are sent: tidied, and only the names of channels. */
export const tidyRegistration = (r: Registration): Registration => ({
  ...r,
  name: cleanText(r.name),
  academy: cleanText(r.academy),
  style: cleanText(r.style),
  channels: r.channels
    .map((c) => ({ ...c, name: channelName(c.name) }))
    .filter((c) => c.name !== ""),
});

type Problems = Partial<Record<keyof Registration, string>>;
/** A plain text of a given length, without a web address. */
const textProblem = (text: string, shortest: number, longest: number, ask: string) => {
  if (text.length < shortest) return ask;
  if (text.length > longest) return `Keep it under ${longest} letters.`;
  return hasLink(text) ? "Leave web addresses out of this one." : undefined;
};

/** What still needs an answer, for tidied answers. The database checks the same again. */
export function registrationProblems(r: Registration): Problems {
  const problems: Problems = {
    name: textProblem(r.name, 2, 60, "Type your name."),
    academy: textProblem(r.academy, 0, 60, ""),
    style: textProblem(r.style, 2, 80, "A few words are enough."),
    trading: r.trading ? undefined : "Pick one.",
    teaching: r.teaching ? undefined : "Pick one.",
    students: r.students ? undefined : "Pick one.",
    channels:
      r.channels.length === 0
        ? "Name one place where you teach or post."
        : r.channels.every((c) => /^[A-Za-z0-9_.-]{2,60}$/.test(c.name))
          ? undefined
          : "Type the name as it is on that service, such as londonopen.",
  };
  return Object.fromEntries(Object.entries(problems).filter(([, p]) => p));
}

/** The one-word answers of mentor_register. */
const REFUSALS = new Map<unknown, string>([
  ["email", "Confirm your email address first: open the message we sent you."],
  ["verified", "You are verified, so these answers can't be changed here."],
  ["stopped", "Jaguar stopped this account from teaching."],
]);
export const registerProblem = (answer: unknown): string | null =>
  answer === "ok" ? null : (REFUSALS.get(answer) ?? "Please check your answers and try again.");

/** One of the choices, or empty. */
const pick = <T extends string>(choices: Record<T, string>, v: unknown): T | "" =>
  typeof v === "string" && Object.hasOwn(choices, v) ? (v as T) : "";
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Reads the one row of mentor_me; null when there is none. */
export function readMentor(rows: unknown): MentorMe | null {
  const row = asList<Record<string, unknown>>(rows)[0];
  const about = row && asRecord<Record<string, unknown>>(row.about);
  if (!row || !about) return null;
  return {
    standing: readStanding(row.standing),
    proof: text(row.proof),
    about: {
      name: text(about.name),
      academy: text(about.academy),
      style: text(about.style),
      trading: pick(YEARS, about.trading),
      teaching: pick(YEARS, about.teaching),
      students: pick(STUDENTS, about.students),
      channels: asList<Record<string, unknown>>(about.channels).flatMap((c) => {
        const on = pick(SERVICES, c.on);
        return on ? [{ on, name: text(c.name) }] : [];
      }),
    },
  };
}
