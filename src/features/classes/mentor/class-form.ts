/**
 * The class form as it is typed: text boxes hold text, so "0," or an empty box
 * is kept exactly as the mentor left it. `draftOf` turns it into a class to
 * check and save. A half-filled new class is saved as they type (the key
 * below), so a reload or a closed laptop never costs them their answers.
 */
import { asValues, parseStored } from "@/lib/stored";
import { isOffered } from "@/features/market/symbols";
import type { ClassDraft, MentorClass } from "../shared/rules/class-rules";
import { cleanText, typedNumber } from "../shared/rules/class-text";
import { isTimeZone, type Lessons } from "../shared/rules/class-time";
import { levelFormOf, levelOf, readLevelForms, type LevelForm } from "../shared/rules/levels";
import { questionsOf, readQuestions } from "../shared/rules/questions";
import { DEFAULTS, readLessons } from "../shared/rules/read-classes";
import {
  NO_RULES,
  readRulesForm,
  rulesFormOf,
  rulesOf,
  type RulesForm,
} from "../shared/rules/rules-form";

/** Where a half-filled new class is kept. It is cleared once the class is made. */
export const FORM_KEY = "jaguar-class-form";

/** The form as it is on screen. Numbers are text here; `draftOf` reads them. */
export type ClassForm = {
  name: string;
  mentorName: string;
  about: string;
  /** Names with commas between them. */
  strategies: string;
  questions: string[];
  levels: LevelForm[];
  language: string;
  markets: string[];
  balance: string;
  rules: RulesForm;
  timeZone: string;
  lessons: Lessons;
  approveStudents: boolean;
  maxStudents: string;
  /** Days as text, or "never". */
  inviteDays: string;
};

/** The choice for an invite that works until the mentor changes it. Saved as null. */
const NEVER = "never";

/** Balance and rules start empty on purpose: those are the mentor's to choose. */
export const emptyForm = (timeZone: string): ClassForm => ({
  name: "",
  mentorName: "",
  about: "",
  strategies: "",
  questions: [],
  levels: [],
  language: DEFAULTS.language,
  markets: [],
  balance: "",
  rules: NO_RULES,
  timeZone,
  lessons: readLessons(null),
  approveStudents: DEFAULTS.approveStudents,
  maxStudents: String(DEFAULTS.maxStudents),
  inviteDays: String(DEFAULTS.inviteDays),
});

/** Saved days, as the value of the form's dropdown. */
export const inviteText = (days: number | null) => (days === null ? NEVER : String(days));

/** A saved class, back in the form to be changed. */
export const formOf = (c: MentorClass): ClassForm => ({
  name: c.name,
  mentorName: c.mentorName,
  about: c.about,
  strategies: c.strategies.join(", "),
  questions: c.questions,
  levels: c.levels.map(levelFormOf),
  language: c.language,
  markets: c.markets,
  balance: String(c.startingBalance),
  rules: rulesFormOf(c),
  timeZone: c.timeZone,
  lessons: c.lessons,
  approveStudents: c.approveStudents,
  maxStudents: String(c.maxStudents),
  inviteDays: inviteText(c.inviteDays),
});

/** "Breakout, pullback" as two names; empty ones and repeats are dropped. */
const namesIn = (text: string) => [...new Set(text.split(",").map(cleanText).filter(Boolean))];

/**
 * The typed form as a class to check and save. A box that holds no number becomes NaN, which
 * classProblems refuses.
 */
export const draftOf = (f: ClassForm): ClassDraft => ({
  name: cleanText(f.name),
  mentorName: cleanText(f.mentorName),
  about: cleanText(f.about),
  strategies: namesIn(f.strategies),
  questions: questionsOf(f.questions),
  levels: f.levels.map((l) => levelOf(l, f.timeZone)),
  language: f.language,
  markets: f.markets,
  startingBalance: typedNumber(f.balance),
  ...rulesOf(f.rules, f.timeZone),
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
    strategies: text("strategies"),
    questions: readQuestions(saved.questions),
    levels: readLevelForms(saved.levels),
    language: text("language"),
    markets: asValues(saved.markets).filter(
      (m): m is string => typeof m === "string" && isOffered(m),
    ),
    balance: text("balance"),
    rules: readRulesForm(saved.rules),
    timeZone: isTimeZone(saved.timeZone) ? saved.timeZone : timeZone,
    lessons: readLessons(saved.lessons),
    approveStudents: saved.approveStudents !== false,
    maxStudents: text("maxStudents"),
    inviteDays: text("inviteDays"),
  };
}
