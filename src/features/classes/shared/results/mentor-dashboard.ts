/**
 * The figures on a mentor's dashboard: all their classes together, each
 * against its current assignment. No screen here; see all-classes.tsx.
 */
import {
  classMistakes,
  classProgress,
  needsMentor,
  type Assignment,
  type CheckedTrade,
  type MentorClass,
  type Progress,
  type Student,
} from "../rules/class-rules";
import { dateIn } from "../rules/class-time";
import { currentTask } from "../rules/task-dates";
import type { Break } from "../rules/trade-rules";

/** A class with its students: what every page about results starts from. */
export type ClassGroup = { cls: MentorClass; students: Student[] };

/** The same, checked against the assignment that is on now. */
export type GroupProgress = ClassGroup & { task: Assignment | undefined; progress: Progress[] };

/** One trade behind a bar: what it was, whose, in which class. */
export type BarTrade = {
  trade: CheckedTrade;
  student: Student;
  cls: MentorClass;
  /** Its assignment, for the rules it was checked against. */
  task?: Assignment;
};

/** Assignment trades that closed on one day, and the trades themselves, so a bar can list them. */
export type TradeDay = { date: string; clean: number; broken: number; trades: BarTrade[] };

/** Every figure on the mentor's dashboard. */
export type Dashboard = {
  groups: GroupProgress[];
  students: number;
  finished: number;
  /** Everyone worth a message, the most broken trades first. */
  needs: { cls: MentorClass; progress: Progress }[];
  /** The mistake most students made, and how many. */
  worst: { kind: Break; students: number } | undefined;
  trades: number;
  /** Trades that kept every rule. */
  clean: number;
  /** The last week, oldest first. */
  days: TradeDay[];
};

const DAYS_SHOWN = 7;
const DAY = 86_400_000;

const isBroken = (t: Progress["trades"][number]) => t.breaks.length > 0;
const brokenIn = (p: Progress) => p.trades.filter(isBroken).length;

/** `zone` is the mentor's own: this page is about their week, across classes. */
export function dashboardOf(groups: ClassGroup[], now: number, zone: string): Dashboard {
  const checked = groups.map((g): GroupProgress => {
    const task = currentTask(g.cls, now);
    return { ...g, task, progress: task ? classProgress(g.students, task, now) : [] };
  });
  const all = checked.flatMap((g) =>
    g.progress.map((progress) => ({ cls: g.cls, task: g.task, progress })),
  );
  const trades = all.flatMap((x) => x.progress.trades);

  // Counted back by date, not by 24 hours, so a clock change can't skip or repeat a day.
  const today = Date.parse(dateIn(now, zone));
  const days = Array.from({ length: DAYS_SHOWN }, (_, i): TradeDay => ({
    date: new Date(today - (DAYS_SHOWN - 1 - i) * DAY).toISOString().slice(0, 10),
    clean: 0,
    broken: 0,
    trades: [],
  }));
  for (const { cls, task, progress } of all)
    for (const t of progress.trades) {
      const day = days.find((d) => d.date === dateIn(t.closedAt, zone));
      if (!day) continue;
      day[isBroken(t) ? "broken" : "clean"] += 1;
      day.trades.push({ trade: t, student: progress.student, cls, task });
    }

  return {
    groups: checked,
    students: groups.reduce((n, g) => n + g.students.length, 0),
    finished: all.filter((x) => x.progress.standing === "done").length,
    needs: all
      .filter((x) => needsMentor(x.progress.standing))
      .sort((x, y) => brokenIn(y.progress) - brokenIn(x.progress)),
    worst: classMistakes(all.map((x) => x.progress)).at(0),
    trades: trades.length,
    clean: trades.filter((t) => !isBroken(t)).length,
    days,
  };
}
