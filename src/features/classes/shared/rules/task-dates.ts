/**
 * When assignments start and end: which one is on now, the same one every
 * week, and a whole class's assignments moved to a new group's first day.
 * Moved by days on the class's calendar, never by hours, so a clock change
 * can't push a last day into the next one.
 */
import type { Assignment, MentorClass } from "./class-rules";
import { DAYS_IN_WEEK, dateIn, endOfDay, momentIn } from "./class-time";

const DAY = 86_400_000;

/** The part of an assignment this file moves. */
type Dates = Pick<Assignment, "startsAt" | "dueAt" | "timeZone">;

/** The newest one that has started. Those still to come are never "current". */
export const currentTask = (
  cls: Pick<MentorClass, "assignments">,
  now: number,
): Assignment | undefined => cls.assignments.find((a) => a.startsAt <= now);

/** The order assignments are always kept in: the latest start first. */
export const newestFirst = (tasks: Assignment[]) =>
  [...tasks].sort((x, y) => y.startsAt - x.startsAt);

/** "2026-12-18" and 7 is "2026-12-25". */
const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** From midnight on its new first day to the end of its new last day. */
function moveDays<T extends Dates>(task: T, days: number): T {
  const moved = (t: number) => addDays(dateIn(t, task.timeZone), days);
  return {
    ...task,
    startsAt: momentIn(moved(task.startsAt), "00:00", task.timeZone),
    dueAt: endOfDay(moved(task.dueAt), task.timeZone),
  };
}

/** The same assignment for this many weeks; the first keeps its own start. */
export const everyWeek = <T extends Dates>(task: T, weeks: number): T[] =>
  Array.from({ length: weeks }, (_, i) => (i === 0 ? task : moveDays(task, i * DAYS_IN_WEEK)));

/** Is it over before the next week's copy starts? */
export const fitsInWeek = (task: Dates) => {
  const lastDay = Date.parse(dateIn(task.dueAt, task.timeZone));
  const firstDay = Date.parse(dateIn(task.startsAt, task.timeZone));
  return lastDay - firstDay < DAYS_IN_WEEK * DAY;
};

/** The same assignments with the same gaps, the oldest one starting on `firstDay`. */
export function startingOn<T extends Dates>(tasks: T[], firstDay: string): T[] {
  if (tasks.length === 0) return [];
  const first = tasks.reduce((a, b) => (b.startsAt < a.startsAt ? b : a));
  const days = (Date.parse(firstDay) - Date.parse(dateIn(first.startsAt, first.timeZone))) / DAY;
  return tasks.map((t) => moveDays(t, days));
}
