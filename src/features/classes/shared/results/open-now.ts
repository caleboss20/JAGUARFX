/**
 * Trades students are in right now, each already checked against the rules of
 * its assignment: the mentor can speak up while it still helps. No screen here;
 * see mentor/components/open-now-card.tsx.
 *
 * A running trade never counts towards an assignment and its result isn't shown:
 * only its end decides those (class-rules.ts).
 */
import {
  breaksAtOpening,
  type Assignment,
  type MentorClass,
  type Student,
} from "../rules/class-rules";
import { currentTask } from "../rules/task-dates";
import type { Break, OpenTrade } from "../rules/trade-rules";
import type { ClassGroup } from "./mentor-dashboard";

export type OpenNow = {
  cls: MentorClass;
  student: Student;
  trade: OpenTrade;
  task: Assignment;
  /** Every rule it already breaks; empty means it keeps them all so far. */
  breaks: Break[];
};

/** Those that break a rule first, then the newest. */
export function openNow(groups: ClassGroup[], now: number): OpenNow[] {
  return groups
    .flatMap(({ cls, students }) =>
      students.flatMap((student) =>
        (student.open ?? []).flatMap((trade) => {
          // The example class's trades name no assignment: they belong to the current one.
          const task = trade.taskId
            ? cls.assignments.find((a) => a.id === trade.taskId)
            : currentTask(cls, now);
          return task ? [{ cls, student, trade, task, breaks: breaksAtOpening(trade, task) }] : [];
        }),
      ),
    )
    .sort(
      (x, y) =>
        Number(y.breaks.length > 0) - Number(x.breaks.length > 0) ||
        y.trade.openedAt - x.trade.openedAt,
    );
}
