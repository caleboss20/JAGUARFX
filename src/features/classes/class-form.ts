/**
 * The class form as it is typed: text boxes hold text, so "0," or an empty box
 * is kept exactly as the mentor left it. `draftOf` turns it into a class to
 * check and save. A half-filled new class is saved as they type (the key
 * below), so a reload or a closed laptop never costs them their answers.
 */
import { asValues, parseStored } from "@/lib/stored";
import { isOffered } from "@/features/market/symbols";
import { limitFromText, type ClassDraft, type MentorClass } from "./class-rules";
import { cleanText, typedNumber } from "./class-text";
import { isTimeZone, type Lessons } from "./class-time";
import { DEFAULTS, readLessons } from "./read-classes";

export const FORM_KEY = "jaguar-class-form";

export type ClassForm = {
  name: string;
  mentorName: string;
  about: string;
  language: string;
  markets: string[];
  balance: string;
  risk: string;
  tradesPerDay: string;
  dailyLoss: string;
  timeZone: string;
  lessons: Lessons;
  approveStudents: boolean;
  maxStudents: string;
  /** Days as text, or "never". */
  inviteDays: string;
};

const NEVER = "never";

/** Balance and limits start empty on purpose: those are the mentor's to choose. */
export const emptyForm = (timeZone: string): ClassForm => ({
  name: "",
  mentorName: "",
  about: "",
  language: DEFAULTS.language,
  markets: [],
  balance: "",
  risk: "",
  tradesPerDay: "",
  dailyLoss: "",
  timeZone,
  lessons: readLessons(null),
  approveStudents: DEFAULTS.approveStudents,
  maxStudents: String(DEFAULTS.maxStudents),
  inviteDays: String(DEFAULTS.inviteDays),
});

const textOf = (n: number | null) => (n === null ? "" : String(n));
export const inviteText = (days: number | null) => (days === null ? NEVER : String(days));

/** A saved class, back in the form to be changed. */
export const formOf = (c: MentorClass): ClassForm => ({
  name: c.name,
  mentorName: c.mentorName,
  about: c.about,
  language: c.language,
  markets: c.markets,
  balance: String(c.startingBalance),
  risk: textOf(c.maxRiskPct),
  tradesPerDay: textOf(c.maxTradesPerDay),
  dailyLoss: textOf(c.maxDailyLossPct),
  timeZone: c.timeZone,
  lessons: c.lessons,
  approveStudents: c.approveStudents,
  maxStudents: String(c.maxStudents),
  inviteDays: inviteText(c.inviteDays),
});

export const draftOf = (f: ClassForm): ClassDraft => ({
  name: cleanText(f.name),
  mentorName: cleanText(f.mentorName),
  about: cleanText(f.about),
  language: f.language,
  markets: f.markets,
  startingBalance: typedNumber(f.balance),
  maxRiskPct: limitFromText(f.risk),
  maxTradesPerDay: limitFromText(f.tradesPerDay),
  maxDailyLossPct: limitFromText(f.dailyLoss),
  timeZone: f.timeZone,
  lessons: f.lessons,
  approveStudents: f.approveStudents,
  maxStudents: typedNumber(f.maxStudents),
  inviteDays: f.inviteDays === NEVER ? null : typedNumber(f.inviteDays),
});

/** The half-filled form as saved; each odd part falls back to empty on its own. */
export function readForm(raw: string, timeZone: string): ClassForm {
  const empty = emptyForm(timeZone);
  const saved = parseStored<Record<string, unknown>>(raw, {});
  const text = (key: keyof ClassForm) =>
    typeof saved[key] === "string" ? saved[key] : (empty[key] as string);
  return {
    name: text("name"),
    mentorName: text("mentorName"),
    about: text("about"),
    language: text("language"),
    markets: asValues(saved.markets).filter(
      (m): m is string => typeof m === "string" && isOffered(m),
    ),
    balance: text("balance"),
    risk: text("risk"),
    tradesPerDay: text("tradesPerDay"),
    dailyLoss: text("dailyLoss"),
    timeZone: isTimeZone(saved.timeZone) ? saved.timeZone : timeZone,
    lessons: readLessons(saved.lessons),
    approveStudents: saved.approveStudents !== false,
    maxStudents: text("maxStudents"),
    inviteDays: text("inviteDays"),
  };
}
