/**
 * An order checked against the assignment before it is placed, so a student
 * learns about a broken rule while it can still be put right. No screen here;
 * components/class-desk.tsx shows it.
 *
 * Uses the same rules as the mentor's page (trade-rules.ts). The database takes
 * every trade and marks it, so this is help for the student and not a lock.
 */
import type { EntryType } from "@/features/trade/paper-engine";
import { breaksAtOpening, type Assignment } from "../shared/rules/class-rules";
import { dateIn } from "../shared/rules/class-time";
import { STRICT_RULES, type Break, type StudentTrade } from "../shared/rules/trade-rules";

/** The order as it would be when it opens. */
export type PlannedTrade = {
  symbol: string;
  side: "buy" | "sell";
  orderType: EntryType;
  riskPct: number | null;
  reward: number | null;
};

/** What stands in the way of the order, and what is only worth knowing. */
export type OrderCheck = {
  /** Rules the mentor says must be followed: the order isn't placed. */
  blocks: Break[];
  /** The others. The student decides, and the mentor sees it. */
  warns: Break[];
};

/**
 * @param closed the student's finished trades for this assignment
 * @param waiting how many are open, or placed and not filled: they will count for the day too
 */
export function checkOrder(
  plan: PlannedTrade,
  task: Assignment,
  closed: StudentTrade[],
  waiting: number,
  now: number,
): OrderCheck {
  const breaks = breaksAtOpening({ ...plan, id: "", strategy: null, openedAt: now }, task);
  const today = closed.filter(
    (t) => dateIn(t.closedAt, task.timeZone) === dateIn(now, task.timeZone),
  );
  if (task.maxTradesPerDay !== null && today.length + waiting >= task.maxTradesPerDay)
    breaks.push("tooMany");
  const lost = -today.reduce((sum, t) => sum + t.resultPct, 0);
  // At the limit nothing is left to lose, so the next trade could only pass it.
  if (task.maxDailyLossPct !== null && lost >= task.maxDailyLossPct) breaks.push("dayLoss");
  const isStrict = (b: Break) =>
    (STRICT_RULES as readonly string[]).includes(b) && (task.strict as string[]).includes(b);
  return { blocks: breaks.filter(isStrict), warns: breaks.filter((b) => !isStrict(b)) };
}
