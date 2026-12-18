"use client";
/**
 * The students of a class, worst first, with the one you picked beside them,
 * trade by trade. Green and red appear only on a trade's result; a broken
 * limit is amber, with words.
 */
import Image from "next/image";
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
} from "../class-rules";
import type { JudgedTrade } from "../performance";
import { breakDetail, RECORD_TEXT, resultR } from "../trade-rules";
import { Replies } from "./replies";
import { resultColour, rText, shortDay } from "./words";

type Show = "all" | "needs" | "done";
const SHOW: { id: Show; label: string; keep: (p: Progress) => boolean }[] = [
  { id: "all", label: "Everyone", keep: () => true },
  { id: "needs", label: "Needs you", keep: (p) => needsMentor(p.standing) },
  { id: "done", label: "Finished", keep: (p) => p.standing === "done" },
];

export function StudentProgress({
  progress,
  task,
  first,
  overTime,
  levelOf,
}: {
  progress: Progress[];
  task: Assignment;
  /** Whose trades show before the mentor picks anyone. */
  first?: string;
  /** The page with a student's results over time. */
  overTime: (studentId: string) => string;
  /** Where a student is on the mentor's path; nothing when the class has no levels. */
  levelOf: (student: Student) => ReactNode;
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

/** "London Session Class" is LS. */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();

/** A student's picture, or their initials. */
export function Face({ student, className }: { student: Student; className?: string }) {
  const { name, photo } = student;
  const [broken, setBroken] = useState<string | null>(null);
  // A photo someone took away since, or that can't load, leaves their initials.
  if (photo?.startsWith("http") && photo !== broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- already a few KB, from the photo storage
      <img
        src={photo}
        alt=""
        onError={() => setBroken(photo)}
        className={cn("size-10 shrink-0 rounded-full object-cover", className)}
      />
    );
  if (photo?.startsWith("/"))
    return (
      <Image
        src={photo}
        alt=""
        // The largest it is shown; sharper screens get a bigger copy by themselves.
        width={64}
        height={64}
        className={cn("size-10 shrink-0 rounded-full object-cover", className)}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "bg-foreground/10 text-foreground grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Who, how far, and where they stand: the inside of a student's row. */
export function StudentSummary({ progress: p, needed }: { progress: Progress; needed: number }) {
  return (
    <>
      <Face student={p.student} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold">{p.student.name}</span>
        <span className="text-muted tabular block text-[12.5px]">
          {p.counted} of {needed} trades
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
}: {
  progress: Progress;
  task: Assignment;
  overTime: string;
  level: ReactNode;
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
            {p.counted} of {task.trades} trades
          </p>
        </div>
      </div>
      {level && <div className="border-border mt-5 border-t pt-4">{level}</div>}
      {p.trades.length === 0 ? (
        <p className="text-muted border-border mt-5 border-t pt-5 text-[13.5px]">
          No trades for this assignment yet.
        </p>
      ) : (
        <>
          <TradeList key={p.student.id} trades={p.trades.map((trade) => ({ trade, task }))} />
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

/** Enough to see how it's going; the rest comes in steps, so hundreds of trades stay quick to open. */
const TRADES_SHOWN = 10;
const TRADES_MORE = 50;

/** Each trade with its result and any rule it broke, the latest first: the same for the mentor and the student. */
export function TradeList({ trades }: { trades: JudgedTrade[] }) {
  const [shown, setShown] = useState(TRADES_SHOWN);
  const latest = [...trades].sort((x, y) => y.trade.closedAt - x.trade.closedAt);
  return (
    <>
      <ul className="divide-border border-border mt-5 divide-y border-y">
        {latest.slice(0, shown).map(({ trade: t, task }) => (
          <li key={`${task.id} ${t.id}`} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium">
                {t.side === "buy" ? "Buy" : "Sell"} {marketName(t.symbol)}
              </p>
              <p className="text-muted tabular text-[12.5px]">
                {shortDay(t.closedAt)},{" "}
                {t.riskPct === null ? "risk unknown" : `${t.riskPct}% risked`}
              </p>
              {t.breaks.map((b) => (
                <p key={b} className="text-brand-ink tabular mt-0.5 text-[12.5px] font-medium">
                  {breakDetail(b, task, marketName(task.symbol))}
                </p>
              ))}
              {t.record && RECORD_TEXT[t.record] && (
                <p className="text-muted mt-0.5 text-[12.5px]">{RECORD_TEXT[t.record]}</p>
              )}
              <Replies questions={task.questions} replies={t.replies} />
            </div>
            <Result pct={t.resultPct} r={resultR(t)} />
          </li>
        ))}
      </ul>
      {trades.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + TRADES_MORE)}
          className="mt-4 text-[13.5px] font-semibold underline underline-offset-2"
        >
          Show {Math.min(TRADES_MORE, trades.length - shown)} more of {trades.length}
        </button>
      )}
    </>
  );
}

/** In R when the risk is known, otherwise in % of the balance. */
function Result({ r, pct }: { r: number | null; pct: number }) {
  // Coloured by the number shown: trades with different risks can add up to +0.1R and still lose %.
  const shown = r ?? pct;
  return (
    <span className={cn("tabular shrink-0 text-[14px] font-semibold", resultColour(shown))}>
      {r === null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : rText(r)}
    </span>
  );
}
