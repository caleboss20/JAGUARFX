/**
 * Time for a class whose people live in different countries.
 *
 * A class has one time zone, the mentor's. "Due Friday" and "3 trades a day"
 * are judged by that clock for every student, so nobody gets a longer day by
 * living further west. Lessons are stored as days and a clock time in that
 * zone, never as moments, so they stay at 18:00 when the clocks change.
 */
export type Lessons = {
  /** 0 is Monday, 6 is Sunday. Empty: no fixed lessons. */
  days: number[];
  /** "18:00", in the class's time zone. */
  time: string;
};

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const MINUTE = 60_000;
const DAY = 86_400_000;
export const DAYS_IN_WEEK = 7;

/** The browser's own list decides, by trying: it throws for a name it doesn't know. */
export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The zone this device is set to. */
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Every zone the browser knows, with `also` (a saved or device zone) always among them. */
export function allTimeZones(also: string): string[] {
  return [...new Set([...Intl.supportedValuesOf("timeZone"), "UTC", also])].sort();
}

/** "Africa/Accra" -> "Accra"; "America/Argentina/Buenos_Aires" -> "Buenos Aires". */
export const cityOf = (zone: string) => zone.split("/").at(-1)!.replaceAll("_", " ");

/** One formatter per zone: making one is slow, and checking trades needs it for every trade. */
const formatters = new Map<string, Intl.DateTimeFormat>();
/** The formatter for a zone, made the first time it is needed. */
function formatterOf(zone: string) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(zone, f);
  }
  return f;
}

/** Clocks only ever change on a quarter of an hour, so one answer holds for all 15 minutes. */
const QUARTER = 15 * MINUTE;
/** How far each zone's clock was from UTC, by quarter of an hour. Asking is slow, and a class can hold thousands of trades. */
const offsets = new Map<string, Map<number, number>>();

/** How far a zone's clock is from UTC during one quarter of an hour, in milliseconds. */
function offsetOf(zone: string, quarter: number): number {
  let known = offsets.get(zone);
  if (!known) offsets.set(zone, (known = new Map()));
  let offset = known.get(quarter);
  if (offset === undefined) {
    const t = quarter * QUARTER;
    const part = Object.fromEntries(
      formatterOf(zone)
        .formatToParts(t)
        .map((p) => [p.type, p.value]),
    );
    offset =
      Date.UTC(+part.year, +part.month - 1, +part.day, +part.hour, +part.minute, +part.second) - t;
    known.set(quarter, offset);
  }
  return offset;
}

/** What the zone's wall clock reads at a moment, written as if it were UTC, to the second. */
const wallClock = (t: number, zone: string): number =>
  Math.floor(t / 1000) * 1000 + offsetOf(zone, Math.floor(t / QUARTER));

/** "2026-12-25": the date in a zone at a moment. */
export const dateIn = (t: number, zone: string) =>
  new Date(wallClock(t, zone)).toISOString().slice(0, 10);

/** "18:05": what a zone's clock reads at a moment. */
export const clockIn = (t: number, zone: string) =>
  new Date(wallClock(t, zone)).toISOString().slice(11, 16);

/**
 * The moment a zone's clock reads this date and time; NaN if unreadable. The
 * offset is looked up twice because the first guess can land on the other side
 * of a clock change. A time the clocks skip becomes the one just after.
 */
export function momentIn(date: string, time: string, zone: string): number {
  const wall = Date.parse(`${date}T${time}Z`);
  if (Number.isNaN(wall)) return NaN;
  const offsetAt = (t: number) => wallClock(t, zone) - Math.floor(t / 1000) * 1000;
  const guess = wall - offsetAt(wall);
  return wall - offsetAt(guess);
}

/** The last moment of a day picked in a date box, by the class's clock; NaN if unreadable. */
export const endOfDay = (date: string, zone: string) => momentIn(date, "23:59:59", zone);

/** "09:30", on a 24-hour clock. */
export const isClockTime = (v: unknown): v is string =>
  typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** When the next lesson starts, or null with no lesson days. One starting this minute counts. */
export function nextLesson({ days, time }: Lessons, zone: string, now: number): number | null {
  if (days.length === 0 || !isClockTime(time)) return null;
  const today = Date.parse(dateIn(now, zone));
  // One day more than a week: today's lesson may be over, and the next one is a week away.
  for (let i = 0; i <= DAYS_IN_WEEK; i++) {
    const day = new Date(today + i * DAY);
    const weekday = (day.getUTCDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK; // JS weeks start on Sunday
    if (!days.includes(weekday)) continue;
    const at = momentIn(day.toISOString().slice(0, 10), time, zone);
    if (at > now - MINUTE) return at;
  }
  return null;
}

/** "Mon, Wed and Fri at 18:00, Accra time", or "" with no lesson days. */
export function lessonText({ days, time }: Lessons, zone: string): string {
  if (days.length === 0) return "";
  const names = [...days].sort((a, b) => a - b).map((d) => WEEKDAYS[d].slice(0, 3));
  const list =
    names.length === DAYS_IN_WEEK
      ? "Every day"
      : new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
  return `${list} at ${time}, ${cityOf(zone)} time`;
}

/** The class teaching next comes first; those with no fixed lessons keep their order at the end. */
export const soonestLesson = <C extends { lessons: Lessons; timeZone: string }>(
  classes: C[],
  now: number,
): C[] => {
  const at = (c: C) => nextLesson(c.lessons, c.timeZone, now) ?? Number.MAX_SAFE_INTEGER;
  return [...classes].sort((x, y) => at(x) - at(y));
};
