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
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  classMistakes,
  classProgress,
  needsMentor,
  type Assignment,
  type AssignmentDraft,
  type MentorClass,
  type Progress,
  type Student,
} from "../../shared/rules/class-rules";
import { BREAK_TEXT } from "../../shared/rules/trade-rules";
import { addressOf } from "../../shared/class-places";
import type { Invite } from "../../shared/server/invites";
import { studentLevels } from "../../shared/results/performance";
import { currentTask } from "../../shared/rules/task-dates";
import { isInLibrary, type TaskTemplate } from "../task-library";
import { draftName, draftsOf, type DraftForm, type TaskDraft } from "../task-drafts";
import { AskFirst } from "../../shared/components/ask-first";
import { AssignmentForm } from "./assignment-form";
import { ChartAnswers } from "./chart-answers";
import { InviteCard } from "./invite-card";
import { LevelMove, type LevelActions } from "./level-move";
import { LevelsCard } from "./levels-card";
import { openNow } from "../../shared/results/open-now";
import { OpenNowCard } from "./open-now-card";
import { PawTrail } from "./paw-trail";
import { RuleList } from "./rule-list";
import { StudentProgress } from "./student-progress";
import { TaskList } from "./task-list";
import { lessonLine, shortDay, studentCount, taskLine } from "../../shared/components/words";

/** The same page for the example class; the actions it isn't given simply don't show. */
export function ClassHome({
  cls,
  students,
  firstStudent,
  taskId,
  use,
  library = [],
  drafts = [],
  onKeepDraft,
  onRemoveDraft,
  now,
  onAssign,
  onCancelTask,
  onSaveTask,
  onChangeClass,
  invite,
  canInvite = false,
  onNewInvite,
  joining,
  studentsKnown = true,
  onMove,
  onUndoMove,
  example = false,
}: {
  cls: MentorClass;
  students: Student[];
  /** Whose trades show first, when the mentor came for one student. */
  firstStudent?: string;
  /** The assignment to show; the current one when left out. */
  taskId?: string;
  /** A saved assignment to set here, which opens the form. */
  use?: string;
  library?: TaskTemplate[];
  /** Every class's drafts; this page shows its own. Left out for the example class. */
  drafts?: TaskDraft[];
  onKeepDraft?: (classId: string, form: DraftForm, id?: string) => string;
  onRemoveDraft?: (id: string) => void;
  now: number;
  /** Left out for the example class, which can't be changed. */
  onAssign?: (drafts: AssignmentDraft[]) => void;
  onCancelTask?: (taskId: string) => void;
  onSaveTask?: (task: Assignment) => void;
  onChangeClass?: () => void;
  invite?: Invite;
  canInvite?: boolean;
  onNewInvite?: () => Promise<string | null>;
  /** Who wants to join and who is in, once there has been an invite. */
  joining?: ReactNode;
  /** False while we can't tell who is in, so the page never claims there is nobody. */
  studentsKnown?: boolean;
  example?: boolean;
} & LevelActions) {
  const from = library.find((t) => t.id === use);
  const [setting, setSetting] = useState(!!from);
  const mine = draftsOf(drafts, cls.id);
  // The draft open in the form, if the form holds one.
  const [draftId, setDraftId] = useState<string>();
  const openDraft = mine.find((d) => d.id === draftId);
  const closeForm = () => {
    setSetting(false);
    setDraftId(undefined);
  };
  // With nothing started yet, the first one to come is worth showing.
  const task =
    cls.assignments.find((a) => a.id === taskId) ?? currentTask(cls, now) ?? cls.assignments.at(-1);
  const openTasks = cls.assignments.filter((a) => a.startsAt <= now && a.dueAt >= now);
  const at = useMemo(() => studentLevels({ cls, students }, now), [cls, students, now]);
  const path = {
    levels: cls.levels,
    moves: cls.moves,
    timeZone: cls.timeZone,
    onMove,
    onUndoMove,
  };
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
            {[studentsKnown && studentCount(students.length), lessonLine(cls, now)]
              .filter(Boolean)
              .join(". ")}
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

      {mine.length > 0 && !setting && onAssign && (
        <section aria-labelledby="drafts-title" className="bg-surface rounded-2xl p-5">
          <h2 id="drafts-title" className="text-[15px] font-semibold">
            Drafts <span className="text-muted font-normal">· only you see them</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {mine.map((d) => (
              <li
                key={d.id}
                className="bg-surface-raised flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
              >
                <div className="min-w-0">
                  <p dir="auto" className="truncate text-[14px] font-medium">
                    {draftName(d)}
                  </p>
                  <p className="text-muted text-[12.5px]">
                    Saved {shortDay(d.savedAt, cls.timeZone)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="secondary"
                    className="h-9"
                    onClick={() => {
                      setDraftId(d.id);
                      setSetting(true);
                    }}
                  >
                    Open
                  </Button>
                  {onRemoveDraft && (
                    <AskFirst
                      action="Delete"
                      title={`Delete the draft "${draftName(d)}"?`}
                      text="It was never posted, so no student has seen it. This can't be undone."
                      yes="Delete it"
                      no="Keep it"
                      onYes={() => onRemoveDraft(d.id)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {openTasks.length > 1 && !setting && (
        <nav aria-label="Open assignments" className="flex flex-wrap gap-1.5">
          {openTasks.map((a) => (
            <Link
              key={a.id}
              href={addressOf({ at: "class", classId: cls.id, task: a.id, example })}
              scroll={false}
              aria-current={a === task ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-2 text-[13px] font-medium transition-colors",
                a === task
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted hover:text-foreground",
              )}
            >
              <bdi>{a.title}</bdi>
            </Link>
          ))}
        </nav>
      )}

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
            from={from}
            library={library}
            now={now}
            key={draftId ?? "new"}
            draft={openDraft}
            studentCount={students.length}
            onCancel={closeForm}
            onKeepDraft={(form, id) => {
              onKeepDraft?.(cls.id, form, id);
              closeForm();
            }}
            onSave={(made) => {
              onAssign(made);
              // Posted, so it is no longer a draft.
              if (openDraft) onRemoveDraft?.(openDraft.id);
              closeForm();
            }}
          />
        ) : task ? (
          <TaskCard
            task={task}
            progress={progress}
            now={now}
            isSaved={isInLibrary(library, task)}
            onSave={onSaveTask && (() => onSaveTask(task))}
          />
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
        <InviteCard
          cls={cls}
          invite={invite}
          now={now}
          canInvite={canInvite}
          onNewInvite={onNewInvite}
        />
      </div>

      {!example && task?.chart && (
        <p className="text-muted text-[13.5px] leading-relaxed">
          Assignments on a past chart don&apos;t reach your students yet. Those with live trades do.
        </p>
      )}

      {joining}

      {students.length > 0 && (
        <OpenNowCard groups={[{ cls, students }]} now={now} example={example} />
      )}

      {students.length === 0 && studentsKnown && (
        <div className="border-border flex flex-col items-center rounded-2xl border px-6 py-8 text-center">
          <PawTrail className="mb-4 max-w-64" />
          <p className="text-[16px] font-semibold">No students yet</p>
          <p className="text-muted mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed">
            When students join, you&apos;ll see each one here: how far they are, and which rules
            they broke.
          </p>
        </div>
      )}
      {students.length > 0 && task?.chart && task.startsAt <= now && (
        <ChartAnswers
          key={task.id}
          task={task}
          chart={task.chart}
          progress={progress}
          first={firstStudent}
        />
      )}
      {students.length > 0 && task && !task.chart && task.startsAt <= now && (
        <StudentProgress
          progress={progress}
          task={task}
          first={firstStudent}
          overTime={(student) => addressOf({ at: "progress", classId: cls.id, student, example })}
          levelOf={(student) => {
            const place = at.get(student.id);
            return place && <LevelMove key={student.id} student={student} at={place} {...path} />;
          }}
          openOf={(id) => openNow([{ cls, students }], now).filter((t) => t.student.id === id)}
          tradeHref={(student, trade) =>
            addressOf({ at: "trade", classId: cls.id, student, trade, example })
          }
        />
      )}
      {cls.assignments.length > 0 && (
        <TaskList
          cls={cls}
          students={students}
          openId={task?.id}
          now={now}
          example={example}
          onCancel={onCancelTask}
        />
      )}
      {cls.levels.length > 0 && <LevelsCard students={students} at={at} {...path} />}
    </div>
  );
}

/** The current assignment, led by the one number a mentor acts on. */
function TaskCard({
  task,
  progress,
  now,
  isSaved,
  onSave,
}: {
  task: Assignment;
  progress: Progress[];
  now: number;
  isSaved: boolean;
  /** Into the library. Left out for the example class. */
  onSave?: () => void;
}) {
  const needs = progress.filter((p) => needsMentor(p.standing)).length;
  const done = progress.filter((p) => p.standing === "done").length;
  const [worst] = classMistakes(progress);
  return (
    <div className="bg-surface-raised flex flex-col justify-between gap-8 rounded-2xl p-6 md:p-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">{task.title}</p>
          <p className="text-muted tabular mt-0.5 text-[13px]">{taskLine(task)}</p>
          <div className="mt-4">
            <RuleList rules={task} />
          </div>
          {onSave && (
            <button
              type="button"
              disabled={isSaved}
              onClick={onSave}
              className="mt-4 text-[13px] font-semibold underline underline-offset-2 disabled:no-underline"
            >
              {isSaved ? "Saved in your library" : "Save to library"}
            </button>
          )}
        </div>
        <span className="border-border bg-surface tabular shrink-0 rounded-full border px-3 py-1 text-[12.5px] font-medium">
          {task.startsAt > now
            ? `Starts ${shortDay(task.startsAt, task.timeZone)}`
            : `${now > task.dueAt ? "Closed" : "Due"} ${shortDay(task.dueAt, task.timeZone)}`}
        </span>
      </div>
      {progress.length === 0 || task.startsAt > now ? (
        <p className="font-display text-[26px] font-semibold tracking-tight">
          {task.startsAt > now ? "Waiting for its first day" : "Ready for your students"}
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
