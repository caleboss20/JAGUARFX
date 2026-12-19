"use client";
/**
 * Trading for a class, for the order form: which assignment the next trade is for,
 * the student's answers, and the rules it would break (order-check.ts).
 * Only on the account made for a class (openClassAccount in paper-engine.ts); on
 * every other account it asks nothing and changes nothing.
 */
import { useMemo, useState } from "react";
import { useNow } from "@/features/plan/use-now";
import type { ClassTag, ClosedTrade, EntryType, PaperState } from "@/features/trade/paper-engine";
import { ANY_MARKET, type Assignment } from "../shared/rules/class-rules";
import { cleanText, hasLink } from "../shared/rules/class-text";
import { checkOrder, type OrderCheck } from "./order-check";
import type { StudentTrade } from "../shared/rules/trade-rules";
import { useJoined } from "./use-joined";

/** The longest answer the database takes (class_trade_open). */
export const MOST_LETTERS = 500;
/** Chosen instead of an assignment: the trade stays on this account and the class isn't told. */
export const PRACTICE = "practice";

/** The order as it stands in the form. */
export type Draft = {
  symbol: string;
  side: "buy" | "sell";
  orderType: EntryType;
  entry: number | undefined;
  stop: number | undefined;
  target: number | undefined;
  /** What it loses at the stop, in money. */
  loss: number;
};

/** Two decimals, as the mentor's pages show it, so both sides judge the same number. */
const round = (n: number) => Math.round(n * 100) / 100;

/** A finished trade on this account, as far as the daily rules need it. */
const studentTrade = (t: ClosedTrade): StudentTrade => {
  const balance = t.balanceAtOpen ?? 0;
  return {
    id: t.id,
    symbol: t.symbol,
    side: t.side,
    strategy: t.forClass?.strategy ?? null,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    riskPct: null,
    reward: null,
    resultPct: balance > 0 ? round((t.pnl / balance) * 100) : 0,
  };
};

/** Each question gets an answer, if only an empty one, so they stay in order. */
const repliesOf = (task: Assignment, typed: Record<string, string>) =>
  task.questions.map((q) => cleanText(typed[q] ?? "").slice(0, MOST_LETTERS));

/**
 * @param classId the class this account was made for; undefined on any other account
 * @param draft the order as it stands, so the rules are checked while the student types
 */
export function useClassDesk(classId: string | undefined, account: PaperState, draft: Draft) {
  const { joined, isKnown, problem } = useJoined(classId !== undefined);
  const now = useNow();
  const [picked, setPicked] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});

  const cls = joined.find((c) => c.id === classId && c.status === "in");
  const open = useMemo(
    () => (cls?.tasks ?? []).filter((t) => !t.chart && t.startsAt <= now && t.dueAt >= now),
    [cls, now],
  );
  if (!classId) return null;

  const fits = (t: Assignment) => t.symbol === ANY_MARKET || t.symbol === draft.symbol;
  const task =
    picked === PRACTICE
      ? undefined
      : (open.find((t) => t.id === picked) ?? open.find(fits) ?? open[0]);

  const isForTask = (t: { forClass?: ClassTag }) => !!task && t.forClass?.taskId === task.id;
  const closed = account.closed.filter(isForTask).map(studentTrade);
  const waiting = [...account.positions, ...account.pending].filter(isForTask).length;
  const distance =
    draft.entry !== undefined && draft.stop !== undefined ? Math.abs(draft.entry - draft.stop) : 0;
  const plan = {
    symbol: draft.symbol,
    side: draft.side,
    orderType: draft.orderType,
    riskPct: distance > 0 ? round((draft.loss / account.balance) * 100) : null,
    reward:
      distance > 0 && draft.target !== undefined && draft.entry !== undefined
        ? round(Math.abs(draft.target - draft.entry) / distance)
        : null,
  };
  const check: OrderCheck = task
    ? checkOrder(plan, task, closed, waiting, now)
    : { blocks: [], warns: [] };
  const replies = task ? repliesOf(task, typed) : [];
  const hasAddress = replies.some(hasLink);
  const tag: ClassTag | undefined = task && {
    classId,
    taskId: task.id,
    strategy: strategy && cls?.settings.strategies.includes(strategy) ? strategy : null,
    replies,
  };
  return {
    cls,
    isKnown,
    problem,
    open,
    task,
    setTask: setPicked,
    strategy,
    setStrategy,
    typed,
    answer: (question: string, text: string) => setTyped({ ...typed, [question]: text }),
    made: closed.length,
    waiting,
    check,
    hasAddress,
    /** Goes with the order, so the trade carries it to its end. */
    tag,
    /** The order can't be placed for this class as it is. */
    isBlocked: (!isKnown && !problem) || check.blocks.length > 0 || hasAddress,
    /** After an order: the next trade gets its own answers. */
    reset: () => setTyped({}),
  };
}
/** What class-desk.tsx shows, and the order form asks before it places an order. */
export type Desk = NonNullable<ReturnType<typeof useClassDesk>>;
