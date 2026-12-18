/**
 * One trade of one student, found again from its web address, with everything
 * its page needs: the assignment, the rules it broke, and the trades before and
 * after it, so a mentor can go through them without returning to a list.
 * No screen here; see mentor/components/trade-page.tsx.
 */
import type { ReplayTrade } from "@/features/journal/replay-trade";
import type { Assignment, Student } from "../rules/class-rules";
import type { Break, OpenTrade, StudentTrade } from "../rules/trade-rules";
import type { ClassGroup } from "./mentor-dashboard";
import { openNow } from "./open-now";
import { tradesOfStudent } from "./performance";

export type Found = { task: Assignment; breaks: Break[] } & (
  { running: true; trade: OpenTrade } | { running: false; trade: StudentTrade }
);

export type OneTrade = Found & {
  student: Student;
  /** Ids, in the order the trades were opened. */
  earlier?: string;
  later?: string;
  /** "3 of 12" */
  place: number;
  count: number;
  /** Every trade of this student, oldest first, for the table under the chart. */
  all: Found[];
};

/** null when it isn't there: an old link, or a student who was removed. */
export function oneTrade(
  group: ClassGroup,
  studentId: string,
  tradeId: string,
  now: number,
): OneTrade | null {
  const student = group.students.find((s) => s.id === studentId);
  if (!student) return null;
  const all: Found[] = [
    ...tradesOfStudent(group, studentId, now).map(({ trade, task }): Found => ({
      running: false,
      trade,
      task,
      breaks: trade.breaks,
    })),
    ...openNow([{ cls: group.cls, students: [student] }], now).map(
      ({ trade, task, breaks }): Found => ({ running: true, trade, task, breaks }),
    ),
  ].sort((x, y) => x.trade.openedAt - y.trade.openedAt);
  const i = all.findIndex((f) => f.trade.id === tradeId);
  if (i < 0) return null;
  return {
    ...all[i],
    student,
    earlier: all[i - 1]?.trade.id,
    later: all[i + 1]?.trade.id,
    place: i + 1,
    count: all.length,
    all,
  };
}

/** For the chart. null when the trade came without usable prices. */
export function replayOfClassTrade(t: StudentTrade | OpenTrade): ReplayTrade | null {
  if (!t.prices) return null;
  const { entry, stop, target, exit } = t.prices;
  const closed = "closedAt" in t;
  return {
    symbol: t.symbol,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: closed ? t.closedAt : null,
    entry,
    stop,
    target,
    exits:
      closed && exit !== null
        ? [{ label: "Exit", at: t.closedAt, price: exit, won: t.resultPct > 0 }]
        : [],
  };
}
