/**
 * Reading saved classes. What is saved can be damaged, or written before a
 * setting existed: a class that can't be recognised is left out, and a missing
 * or odd setting takes its plain default, so an old class keeps working.
 */
import { isOffered } from "@/features/market/symbols";
import { asList, asValues, parseStored } from "@/lib/stored";
import {
  INVITE_DAYS,
  LIMITS,
  type Assignment,
  type ClassDraft,
  type MentorClass,
} from "./class-rules";
import { DAYS_IN_WEEK, isClockTime, isTimeZone, type Lessons } from "./class-time";
import { readChart } from "./chart-task";
import { readLevels, readMoves } from "./levels";
import { readQuestions } from "./questions";
import { newestFirst } from "./task-dates";
import { isLanguage } from "./languages";
import { readSide } from "./rules-form";
import { isWindow, type TradeRules, type TradingWindow } from "./trade-rules";

/** What a setting is when the mentor hasn't touched it. The safer choice where safety is involved. */
export const DEFAULTS = {
  language: "en",
  lessonTime: "18:00",
  approveStudents: true,
  maxStudents: 30,
  inviteDays: 30,
} as const;

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numberOrNull = (v: unknown) => (isNumber(v) ? v : null);

/** Lesson days and time; anything odd is dropped. Also reads the half-filled form. */
export function readLessons(v: unknown): Lessons {
  const saved = (v ?? {}) as Partial<Lessons>;
  const days = asValues(saved.days).filter(
    (d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) < DAYS_IN_WEEK,
  );
  return {
    days: [...new Set(days)],
    time: isClockTime(saved.time) ? saved.time : DEFAULTS.lessonTime,
  };
}

function readHours(v: unknown): TradingWindow[] | null {
  const windows = asList<TradingWindow>(v).filter(isWindow);
  return windows.length > 0 ? windows : null;
}

/** Classes saved before a rule existed read it as off. */
const readRules = (v: Partial<TradeRules>, zone: string): TradeRules => ({
  maxRiskPct: numberOrNull(v.maxRiskPct),
  needStop: v.needStop === true,
  minReward: numberOrNull(v.minReward),
  hours: readHours(v.hours),
  side: readSide(v.side),
  countBroken: v.countBroken !== false,
  maxTradesPerDay: numberOrNull(v.maxTradesPerDay),
  maxDailyLossPct: numberOrNull(v.maxDailyLossPct),
  timeZone: isTimeZone(v.timeZone) ? v.timeZone : zone,
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** A limit has to be a number or null: a damaged one must not quietly become "no limit". */
const hasRiskLimit = (v: Record<string, unknown>) =>
  v.maxRiskPct === null || isNumber(v.maxRiskPct);

/**
 * An assignment without its dates, as the library keeps it; null if it can't be
 * recognised. One with a damaged chart is left out: it must not turn into an
 * assignment for live trades.
 */
export function readTaskParts(a: unknown, zone: string) {
  if (!isRecord(a) || ![a.id, a.title, a.symbol].every(isText) || !isNumber(a.trades)) return null;
  if (!hasRiskLimit(a)) return null;
  const chart = a.chart ? readChart(a.chart) : null;
  if (a.chart && !chart) return null;
  const task = a as unknown as Assignment;
  return { ...task, ...readRules(task, zone), questions: readQuestions(a.questions), chart };
}

/** Those saved before assignments could be prepared ahead started when they were made. */
function readAssignment(a: unknown, zone: string): Assignment | null {
  const task = readTaskParts(a, zone);
  if (!task || ![task.createdAt, task.dueAt].every(isNumber)) return null;
  return { ...task, startsAt: isNumber(task.startsAt) ? task.startsAt : task.createdAt };
}

const isClass = (c: unknown): c is MentorClass =>
  isRecord(c) &&
  [c.id, c.name, c.code].every(isText) &&
  [c.startingBalance, c.createdAt].every(isNumber) &&
  hasRiskLimit(c);

function readClass(c: MentorClass, zone: string): MentorClass {
  const rules = readRules(c, zone);
  const settings: ClassDraft = {
    name: c.name,
    startingBalance: c.startingBalance,
    strategies: asValues(c.strategies).filter(isText).slice(0, LIMITS.strategies.max),
    questions: readQuestions(c.questions),
    levels: readLevels(c.levels),
    ...rules,
    mentorName: isText(c.mentorName) ? c.mentorName : "",
    about: isText(c.about) ? c.about : "",
    language: isLanguage(c.language) ? c.language : DEFAULTS.language,
    markets: asValues(c.markets).filter((m): m is string => isText(m) && isOffered(m)),
    lessons: readLessons(c.lessons),
    // Only a clear "false" lets students in unseen.
    approveStudents: c.approveStudents !== false,
    maxStudents:
      isNumber(c.maxStudents) && c.maxStudents <= LIMITS.students.max
        ? c.maxStudents
        : DEFAULTS.maxStudents,
    inviteDays: INVITE_DAYS.includes(c.inviteDays as never) ? c.inviteDays : DEFAULTS.inviteDays,
  };
  return {
    ...settings,
    id: c.id,
    linkToken: isText(c.linkToken) ? c.linkToken : "",
    code: c.code,
    codeMadeAt: isNumber(c.codeMadeAt) ? c.codeMadeAt : c.createdAt,
    createdAt: c.createdAt,
    moves: readMoves(c.moves),
    assignments: newestFirst(
      asValues(c.assignments)
        .map((a) => readAssignment(a, rules.timeZone))
        .filter((a) => a !== null),
    ),
  };
}

/** Saved classes that make sense. `zone` is used by classes saved before they had one. */
export const readClasses = (raw: string, zone: string): MentorClass[] =>
  asValues(parseStored<unknown[]>(raw, []))
    .filter(isClass)
    .map((c) => readClass(c, zone));
