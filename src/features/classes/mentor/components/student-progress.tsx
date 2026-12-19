"use client";
/**
 * The students of a class, worst first, with the one you picked beside them,
 * trade by trade. Green and red appear only on a trade's result; a broken
 * limit is amber, with words.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  marketName,
  needsMentor,
  STANDING_TEXT,
  type Assignment,
  type Progress,
  type Standing,
  type Student,
} from "../../shared/rules/class-rules";
import { breakDetail, resultR } from "../../shared/rules/trade-rules";
import type { OpenNow } from "../../shared/results/open-now";
import { Face, TradingNow } from "../../shared/components/face";
import { Result, TradeList } from "../../shared/components/trade-list";

type Show = "all" | "needs" | "done";
const SHOW: { id: Show; label: string; keep: (p: Progress) => boolean }[] = [
  { id: "all", label: "Everyone", keep: () => true },
  { id: "needs", label: "Needs you", keep: (p) => needsMentor(p.standing) },
  { id: "done", label: "Finished", keep: (p) => p.standing === "done" },
];

/** The list on the left, the student that is picked on the right. */
export function StudentProgress({
  progress,
  task,
  first,
  overTime,
  levelOf,
  openOf,
  tradeHref,
}: {
  progress: Progress[];
  task: Assignment;
  /** Whose trades show before the mentor picks anyone. */
  first?: string;
  /** The page with a student's results over time. */
  overTime: (studentId: string) => string;
  /** Where a student is on the mentor's path; nothing when the class has no levels. */
  levelOf: (student: Student) => ReactNode;
  /** The trades a student is in right now, whatever assignment they are for. */
  openOf: (studentId: string) => OpenNow[];
  /** The page with one trade on its chart. */
  tradeHref: (studentId: string, tradeId: string) => string;
}) {
  const [show, setShow] = useState<Show>("all");
  const [picked, setPicked] = useState(first);
  const rows = progress.filter(SHOW.find((s) => s.id === show)!.keep);
  const open = rows.find((p) => p.student.id === picked) ?? rows[0];

  return (
    <div className="grid items-start gap-5 @2xl:grid-cols-[1fr_280px] @4xl:grid-cols-[1fr_400px]">
      <section aria-label="Students" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">Students</h2>
          <div className="bg-surface-raised flex rounded-full p-1">
            {SHOW.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={show === s.id}
                onClick={() => setShow(s.id)}
                className={cn(
                  "tabular rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors",
                  show === s.id
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground",
                )}
              >
                {s.label} {progress.filter(s.keep).length}
              </button>
            ))}
          </div>
        </div>
        <ul className="space-y-2">
          {rows.map((p) => (
            <StudentRow
              key={p.student.id}
              progress={p}
              needed={task.trades}
              active={p === open}
              onPick={() => setPicked(p.student.id)}
            />
          ))}
          {rows.length === 0 && (
            <li className="text-muted bg-surface-raised rounded-xl px-4 py-8 text-center text-[13.5px]">
              {show === "needs" ? "Nobody needs you right now." : "Nobody has finished yet."}
            </li>
          )}
        </ul>
      </section>
      {open && (
        <StudentDetail
          progress={open}
          task={task}
          overTime={overTime(open.student.id)}
          level={levelOf(open.student)}
          running={openOf(open.student.id)}
          tradeHref={(id) => tradeHref(open.student.id, id)}
        />
      )}
    </div>
  );
}

const PILL: Record<Standing, string> = {
  look: "bg-brand/15 text-brand-ink",
  missed: "bg-brand/15 text-brand-ink",
  idle: "border-border text-muted border",
  going: "border-border text-foreground border",
  done: "bg-foreground text-background",
};

/** Who, how far, and where they stand: the inside of a student's row. */
export function StudentSummary({ progress: p, needed }: { progress: Progress; needed: number }) {
  return (
    <>
      <Face student={p.student} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold">{p.student.name}</span>
        <span className="text-muted tabular block text-[12.5px]">
          {p.counted} of {needed} trades <TradingNow student={p.student} className="ml-1.5" />
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium whitespace-nowrap",
          PILL[p.standing],
        )}
      >
        {STANDING_TEXT[p.standing]}
      </span>
    </>
  );
}

/** One student in the list. The whole row can be clicked. */
function StudentRow({
  progress: p,
  needed,
  active,
  onPick,
}: {
  progress: Progress;
  needed: number;
  active: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={active}
        className={cn(
          "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors",
          active
            ? "border-foreground/40 bg-surface-raised"
            : "border-border bg-surface hover:bg-surface-raised",
        )}
      >
        <StudentSummary progress={p} needed={needed} />
      </button>
    </li>
  );
}

/** One student's trades in this assignment, each with the limit it broke, if any. */
function StudentDetail({
  progress: p,
  task,
  overTime,
  level,
  running,
  tradeHref,
}: {
  progress: Progress;
  task: Assignment;
  overTime: string;
  level: ReactNode;
  running: OpenNow[];
  tradeHref: (tradeId: string) => string;
}) {
  const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
  const inR = p.trades.map(resultR).filter((r) => r !== null);
  // A trade with no stop has no R, and a total that leaves it out would mislead: use % then.
  const totalR = inR.length === p.trades.length ? sum(inR) : null;
  return (
    <section
      aria-label={p.student.name}
      className="border-border bg-surface rounded-2xl border p-5 @2xl:sticky @2xl:top-6"
    >
      <div className="flex items-center gap-3.5">
        <Face student={p.student} className="size-12 text-[15px]" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[18px] font-semibold">{p.student.name}</h3>
          <p className="text-muted tabular text-[13px]">
            {p.counted} of {task.trades} trades{" "}
            <TradingNow student={p.student} className="ml-1.5" />
          </p>
        </div>
      </div>
      {level && <div className="border-border mt-5 border-t pt-4">{level}</div>}
      {running.map(({ trade: t, breaks, task: its }) => (
        <Link
          key={t.id}
          href={tradeHref(t.id)}
          className="bg-surface-raised hover:bg-foreground/10 mt-5 block rounded-xl p-4 transition-colors"
        >
          <span className="flex items-baseline justify-between gap-3 text-[13.5px] font-semibold">
            In a trade now
            <span className="text-[12.5px] underline underline-offset-2">Watch it</span>
          </span>
          <span className="text-muted tabular mt-1 block text-[12.5px]">
            {t.side === "buy" ? "Buy" : "Sell"} {marketName(t.symbol)},{" "}
            {t.riskPct === null ? "no stop loss" : `${t.riskPct}% at risk`}
          </span>
          {breaks.map((b) => (
            <span key={b} className="text-brand-ink mt-0.5 block text-[12.5px] font-medium">
              {breakDetail(b, its, marketName(its.symbol))}
            </span>
          ))}
        </Link>
      ))}
      {p.trades.length === 0 ? (
        <p className="text-muted border-border mt-5 border-t pt-5 text-[13.5px]">
          No finished trades for this assignment yet.
        </p>
      ) : (
        <>
          <TradeList
            key={p.student.id}
            trades={p.trades.map((trade) => ({ trade, task }))}
            hrefOf={({ trade }) => tradeHref(trade.id)}
          />
          <p className="mt-4 flex items-baseline justify-between text-[13.5px] font-semibold">
            Total <Result pct={sum(p.trades.map((t) => t.resultPct))} r={totalR} />
          </p>
          <p className="text-muted mt-2 text-[12px] leading-relaxed">
            {totalR === null
              ? "The total is in % of the balance, because a trade without a stop loss can't be measured in R."
              : "R is the result compared with what was risked. +2R means they made twice what they risked."}
          </p>
        </>
      )}
      <Link
        href={overTime}
        className="mt-4 block text-[13.5px] font-semibold underline underline-offset-2"
      >
        See {p.student.name.split(" ")[0]} over time
      </Link>
    </section>
  );
}
