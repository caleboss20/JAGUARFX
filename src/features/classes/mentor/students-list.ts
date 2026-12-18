/**
 * Every student of every class as one list: what each card on the mentor's
 * Students page says, and finding one among hundreds. No screen here; see
 * components/students-page.tsx.
 */
import {
  needsMentor,
  progressOf,
  type MentorClass,
  type Progress,
  type Student,
} from "../shared/rules/class-rules";
import type { ClassGroup } from "../shared/results/mentor-dashboard";
import { performanceOf, studentLevels } from "../shared/results/performance";
import { currentTask } from "../shared/rules/task-dates";

/** What one card on the Students page says. */
export type StudentCard = {
  cls: MentorClass;
  student: Student;
  /** The name of their level; null when the class has none, or they finished them all. */
  level: string | null;
  /** Against the class's current assignment; nothing while there is none. */
  progress: Progress | undefined;
  /** What the current assignment asks for. */
  asked: number;
  /** Trades for assignments since they joined, and how many kept every rule. */
  trades: number;
  kept: number;
};

/** Those who need the mentor come first, then by name. Someone in two classes has a card in each. */
export function studentCards(groups: ClassGroup[], now: number): StudentCard[] {
  return groups
    .flatMap((group) => {
      const { cls, students } = group;
      const task = currentTask(cls, now);
      const levels = studentLevels(group, now);
      const everything = { studentId: null, strategy: null, days: null };
      const results = new Map(
        // The time zone only decides which week a trade falls in, and no week is used here.
        performanceOf([group], everything, now, cls.timeZone).students.map((r) => [
          r.student.id,
          r,
        ]),
      );
      return students.map((student): StudentCard => {
        const at = levels.get(student.id);
        const result = results.get(student.id);
        return {
          cls,
          student,
          level: (at && cls.levels[at.index]?.name) ?? null,
          progress: task && progressOf(student, task, now),
          // A question on a past chart has one answer.
          asked: task ? (task.chart ? 1 : task.trades) : 0,
          trades: result?.trades ?? 0,
          kept: result?.kept ?? 0,
        };
      });
    })
    .sort(
      (x, y) =>
        Number(isNeeding(y)) - Number(isNeeding(x)) || x.student.name.localeCompare(y.student.name),
    );
}

/** Broke a rule or ran out of time: worth a message from the mentor. */
export const isNeeding = (c: StudentCard) => !!c.progress && needsMentor(c.progress.standing);
/** Did everything the current assignment asks. */
export const isFinished = (c: StudentCard) => c.progress?.standing === "done";

/** Without capitals and accents, so "kofi" finds "Kófi". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether a name has every word typed, in any order: "mensah ef" finds "Efua Mensah". */
export const hasWords = (name: string, typed: string) =>
  plain(typed)
    .split(/\s+/)
    .every((word) => plain(name).includes(word));
