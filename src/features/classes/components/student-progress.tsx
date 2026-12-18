"use client";
/**
 * The students of a class, worst first, with the one you picked beside them,
 * trade by trade. Green and red appear only on a trade's result; a broken
 * limit is amber, with words.
 */
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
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
import type { Level, LevelAt } from "../levels";
import { breakDetail, resultR } from "../trade-rules";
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
  levels,
  levelAt,
}: {
  progress: Progress[];
  task: Assignment;
  /** Whose trades show before the mentor picks anyone. */
  first?: string;
  /** The page with a student's results over time. */
  overTime: (studentId: string) => string;
  levels: Level[];
  levelAt: Map<string, LevelAt>;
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
          level={levelLine(levels, levelAt.get(open.student.id))}
        />
      )}
    </div>
  );
}

/** "Level 2, Keep the rules: 12 of 20 trades" */
function levelLine(levels: Level[], at?: LevelAt): string {
  if (!at || levels.length === 0) return "";
  if (at.index === levels.length) return "Finished every level";
  const level = levels[at.index];
  return `Level ${at.index + 1}, ${level.name}: ${at.done} of ${level.trades} trades`;
}

const PILL: Record<Standing, string> = {
  look: "bg-brand/15 text-brand-ink",
  missed: "bg-brand/15 text-brand-ink",
  idle: "border-border text-muted border",
  going: "border-border text-foreground border",
  done: "bg-foreground text-background",
};

/** A student's picture, or their initials. */
export function Face({ student, className }: { student: Student; className?: string }) {
  const { name, photo } = student;
  if (photo)
    return (
      <Image
        src={photo}
        alt=""
        width={48}
        height={48}
        className={cn("size-10 shrink-0 rounded-full object-cover", className)}
      />
    );
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "bg-foreground/10 text-foreground grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
        className,
      )}
    >
      {letters}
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
  level: string;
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
          {level && <p className="tabular text-[13px] font-medium">{level}</p>}
        </div>
      </div>
      {p.trades.length === 0 ? (
        <p className="text-muted border-border mt-5 border-t pt-5 text-[13.5px]">
          No trades for this assignment yet.
        </p>
      ) : (
        <>
          <ul className="divide-border border-border mt-5 divide-y border-y">
            {p.trades.map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 py-3">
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
                  <Replies questions={task.questions} replies={t.replies} />
                </div>
                <Result pct={t.resultPct} r={resultR(t)} />
              </li>
            ))}
          </ul>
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
