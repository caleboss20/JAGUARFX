"use client";
/**
 * The mentor's class:
 *
 *   [ who needs you ]             [ invite code, on amber ]
 *   [ the students, worst first ] [ the one you picked ]
 *
 * The columns follow the room the page really has (container queries), since
 * the sidebar can be wide, narrow or hidden. Every figure comes from class-rules.ts.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  classMistakes,
  classProgress,
  marketName,
  needsMentor,
  type Assignment,
  type AssignmentDraft,
  type MentorClass,
  type Progress,
  type Student,
} from "../class-rules";
import { BREAK_TEXT } from "../trade-rules";
import { addressOf } from "../class-places";
import { AssignmentForm } from "./assignment-form";
import { InviteCard } from "./invite-card";
import { PawTrail } from "./paw-trail";
import { RuleList } from "./rule-list";
import { StudentProgress } from "./student-progress";
import { lessonLine, shortDay, studentCount } from "./words";

export function ClassHome({
  cls,
  students,
  firstStudent,
  now,
  onAssign,
  onChangeClass,
  onNewInvite,
  example = false,
}: {
  cls: MentorClass;
  students: Student[];
  /** Whose trades show first, when the mentor came for one student. */
  firstStudent?: string;
  now: number;
  /** Left out for the example class, which can't be changed. */
  onAssign?: (d: AssignmentDraft) => void;
  onChangeClass?: () => void;
  onNewInvite?: () => void;
  example?: boolean;
}) {
  const [setting, setSetting] = useState(false);
  const task = cls.assignments[0] as Assignment | undefined;
  const progress = task ? classProgress(students, task, now) : [];

  return (
    <div className="@container space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1
            dir="auto"
            className="font-display truncate text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight"
          >
            {cls.name}
          </h1>
          <p className="text-muted tabular mt-1 text-[14px]">
            {[studentCount(students.length), lessonLine(cls, now)].filter(Boolean).join(". ")}
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink
            href={addressOf({ at: "progress", classId: cls.id, example })}
            variant="secondary"
            className="h-10"
          >
            Student progress
          </ButtonLink>
          {onChangeClass && (
            <Button variant="secondary" onClick={onChangeClass} className="h-10">
              Class settings
            </Button>
          )}
          {onAssign && task && !setting && (
            <Button variant="secondary" onClick={() => setSetting(true)} className="h-10">
              New assignment
            </Button>
          )}
        </div>
      </header>

      <div
        className={cn(
          "grid gap-5 @2xl:grid-cols-[1fr_260px] @4xl:grid-cols-[1fr_320px]",
          // The assignment form can be long; the invite card shouldn't stretch beside it.
          setting && "items-start",
        )}
      >
        {setting && onAssign ? (
          <AssignmentForm
            cls={cls}
            now={now}
            onCancel={() => setSetting(false)}
            onSave={(d) => {
              onAssign(d);
              setSetting(false);
            }}
          />
        ) : task ? (
          <TaskCard task={task} progress={progress} now={now} />
        ) : (
          <div className="bg-surface-raised flex flex-col items-start justify-center rounded-2xl p-6 md:p-8">
            <h2 className="font-display text-[26px] font-semibold tracking-tight">
              Set your first assignment
            </h2>
            <p className="text-muted mt-2 max-w-md text-[14px] leading-relaxed">
              Choose the market, the number of trades and the last day. Jaguar does the checking.
            </p>
            <div className="mt-4">
              <RuleList rules={cls} />
            </div>
            {onAssign && (
              <Button onClick={() => setSetting(true)} className="mt-5 h-11 px-6 font-semibold">
                Set an assignment
              </Button>
            )}
          </div>
        )}
        <InviteCard cls={cls} now={now} onNewInvite={onNewInvite} />
      </div>

      {students.length === 0 && (
        <div className="border-border flex flex-col items-center rounded-2xl border px-6 py-8 text-center">
          <PawTrail className="mb-4 max-w-64" />
          <p className="text-[16px] font-semibold">No students yet</p>
          <p className="text-muted mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed">
            When students join, you&apos;ll see each one here: how far they are, and which rules
            they broke.
          </p>
        </div>
      )}
      {students.length > 0 && task && (
        <StudentProgress
          progress={progress}
          task={task}
          first={firstStudent}
          overTime={(student) => addressOf({ at: "progress", classId: cls.id, student, example })}
        />
      )}
    </div>
  );
}

/** The current assignment, led by the one number a mentor acts on. */
function TaskCard({
  task,
  progress,
  now,
}: {
  task: Assignment;
  progress: Progress[];
  now: number;
}) {
  const needs = progress.filter((p) => needsMentor(p.standing)).length;
  const done = progress.filter((p) => p.standing === "done").length;
  const [worst] = classMistakes(progress);
  return (
    <div className="bg-surface-raised flex flex-col justify-between gap-8 rounded-2xl p-6 md:p-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">{task.title}</p>
          <p className="text-muted tabular mt-0.5 text-[13px]">
            {marketName(task.symbol)}, {task.trades} {task.trades === 1 ? "trade" : "trades"}
          </p>
          <div className="mt-4">
            <RuleList rules={task} />
          </div>
        </div>
        <span className="border-border bg-surface tabular shrink-0 rounded-full border px-3 py-1 text-[12.5px] font-medium">
          {now > task.dueAt ? "Closed" : "Due"} {shortDay(task.dueAt, task.timeZone)}
        </span>
      </div>
      {progress.length === 0 ? (
        <p className="font-display text-[26px] font-semibold tracking-tight">
          Ready for your students
        </p>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <p className="font-display tabular text-[34px] leading-[1.08] font-semibold tracking-tight md:text-[42px]">
            {needs === 0 ? "Nobody" : studentCount(needs)}
            <br />
            {needs > 1 ? "need you" : "needs you"}
          </p>
          <div className="w-full max-w-60 text-[13px]">
            <p className="tabular flex justify-between font-medium">
              <span>Finished</span>
              <span>
                {done} of {progress.length}
              </span>
            </p>
            <div className="bg-foreground/10 mt-2 h-1.5 overflow-hidden rounded-full">
              <div
                className="bg-foreground h-full rounded-full"
                style={{ width: `${(done / progress.length) * 100}%` }}
              />
            </div>
            <p className="text-muted mt-2.5 leading-snug">
              {worst
                ? `Most common mistake: ${BREAK_TEXT[worst.kind].toLowerCase()} (${studentCount(worst.students)})`
                : "No rules broken so far"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
