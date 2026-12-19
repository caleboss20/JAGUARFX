/**
 * The student's choice, for each class: may the mentor watch a trade while it
 * runs, or only see it once it has closed? Watching is on until they switch it
 * off. Either way every class trade reaches the mentor when it closes, so
 * the choice can't hide a loss.
 *
 * A trade that waits is simply not sent yet (trade-report.ts). The mentor's side
 * never learns that there is one.
 */
import { asRecord, parseStored } from "@/lib/stored";

/** Saved as { "<class id>": true } for the classes that wait. Follows the student to other devices. */
export const WAIT_KEY = "jaguar-class-wait-for-close";

/** null when the save is damaged. */
const read = (saved: string) =>
  saved === "" ? {} : asRecord<Record<string, unknown>>(parseStored<unknown>(saved, null));

/** A damaged choice waits: showing a trade late can be put right, showing it against their will can't. */
export function waitsForClose(saved: string, classId: string): boolean {
  const choices = read(saved);
  return !choices || (Object.hasOwn(choices, classId) && choices[classId] === true);
}

/** The new save after one class changed; the others keep theirs. */
export function withChoice(saved: string, classId: string, waits: boolean): string {
  return JSON.stringify({ ...read(saved), [classId]: waits });
}
