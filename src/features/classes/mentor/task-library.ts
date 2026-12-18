/**
 * The mentor's library: assignments saved without dates, to use again in any
 * class. Saved as one value (`jaguar-class-library`); see use-library.ts.
 */
import { asValues, parseStored } from "@/lib/stored";
import type { Assignment } from "../shared/rules/class-rules";
import { readTaskParts } from "../shared/rules/read-classes";
import { rulesText } from "../shared/rules/trade-rules";

/** Everything but the dates, which belong to one class and one week. */
export type TaskTemplate = Omit<Assignment, "createdAt" | "startsAt" | "dueAt"> & {
  savedAt: number;
};

/** Room for years of teaching, and an end to how much is saved (a chart is about 6 KB). */
export const LIBRARY_SIZE = 100;

/** Everything that makes two assignments the same exercise. */
const contentOf = (t: TaskTemplate | Assignment) =>
  JSON.stringify([t.title, t.symbol, t.trades, t.questions, t.chart, rulesText(t)]);

export const isInLibrary = (library: TaskTemplate[], task: Assignment) =>
  library.some((t) => contentOf(t) === contentOf(task));

/** An assignment without its dates, ready to save under a new id. */
export function templateOf(task: Assignment, id: string, savedAt: number): TaskTemplate {
  const rest: Partial<Assignment> = { ...task };
  delete rest.createdAt;
  delete rest.startsAt;
  delete rest.dueAt;
  return { ...(rest as TaskTemplate), id, savedAt };
}

/** Saved templates that make sense, the newest first. */
export const readLibrary = (raw: string, zone: string): TaskTemplate[] =>
  asValues(parseStored<unknown[]>(raw, []))
    .map((t) => readTaskParts(t, zone))
    .filter((t) => t !== null)
    .map((t) => ({ ...t, savedAt: Number((t as { savedAt?: unknown }).savedAt) || 0 }))
    .slice(0, LIBRARY_SIZE);
