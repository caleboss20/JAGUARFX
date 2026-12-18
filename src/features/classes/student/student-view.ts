/**
 * What a student's Class page says first: the one thing to do next, worked out
 * from their class. No screens here, so every case can be tested.
 *
 * It uses the same checks as the mentor's page (progressOf), so a student and
 * their mentor always see the same count.
 */
import {
  progressOf,
  type Assignment,
  type MentorClass,
  type Progress,
  type Student,
} from "../shared/rules/class-rules";
import { moveOf } from "../shared/server/class-trades";
import type { LearningClass } from "./use-joined";
import { currentTask } from "../shared/rules/task-dates";

/** The large line on the banner, and the smaller one below it. */
export type Headline = { title: string; text: string };
/** The assignment a student is on, and how far they are. */
export type StudentTask = { task: Assignment; progress: Progress };

/** null while the class has no assignment yet. */
export function studentTask(cls: MentorClass, me: Student, now: number): StudentTask | null {
  const task = currentTask(cls, now);
  return task ? { task, progress: progressOf(me, task, now) } : null;
}

/** A past chart has one answer; anything else asks for a number of trades. */
export const tradesAsked = (task: Assignment) => (task.chart ? 1 : task.trades);

/** "3 trades to go", with only the trades that count taken off. */
export function headlineOf(open: StudentTask | null, isWaiting: boolean, now: number): Headline {
  if (isWaiting)
    return {
      title: "Almost in",
      text: "Your mentor has your request. Practise on your own account while you wait.",
    };
  if (!open)
    return {
      title: "You're in",
      text: "Your mentor's assignments will show here. Until then, practise with the class rules.",
    };
  const { task, progress } = open;
  const left = tradesAsked(task) - progress.counted;
  if (left <= 0) return { title: "All done", text: `You finished "${task.title}".` };
  if (now > task.dueAt)
    return {
      title: "Time ran out",
      text: `"${task.title}" has closed. Talk to your mentor about it.`,
    };
  if (task.chart) return { title: "One chart to answer", text: task.title };
  return { title: `${left} ${left === 1 ? "trade" : "trades"} to go`, text: task.title };
}

/** By the clock on the student's own device. */
export function greeting(now: number): string {
  const hour = new Date(now).getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/**
 * A class someone joined, in the shape the class screens use. `me` is the id
 * their own trades go by on that page.
 */
export const classOfJoined = (
  { id, settings, tasks, placed }: Pick<LearningClass, "id" | "settings" | "tasks" | "placed">,
  me: string,
): MentorClass => ({
  ...settings,
  id,
  createdAt: 0,
  assignments: tasks,
  moves: moveOf(settings.levels, me, placed),
});
