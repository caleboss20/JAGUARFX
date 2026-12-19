"use client";
/** Every assignment of a class: those to come, those open now, and those that ended. */
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import {
  classProgress,
  type Assignment,
  type MentorClass,
  type Student,
} from "../../shared/rules/class-rules";
import { AskFirst } from "../../shared/components/ask-first";
import { FLAT_CARD } from "../../shared/components/figures";
import { shortDay, taskLine } from "../../shared/components/words";

/** Ended ones shown before the mentor asks for the rest. */
const ENDED_SHOWN = 3;

export function TaskList({
  cls,
  students,
  openId,
  now,
  example,
  onCancel,
}: {
  cls: MentorClass;
  students: Student[];
  /** The one on the page now. */
  openId?: string;
  now: number;
  example: boolean;
  /** For one that hasn't started. Left out for the example class. */
  onCancel?: (taskId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const ahead = cls.assignments.filter((a) => a.startsAt > now).toReversed();
  const open = cls.assignments.filter((a) => a.startsAt <= now && a.dueAt >= now);
  const ended = cls.assignments.filter((a) => a.dueAt < now && a.startsAt <= now);
  const row = (a: Assignment) => (
    <TaskRow
      key={a.id}
      task={a}
      when={whenOf(a, now)}
      href={addressOf({ at: "class", classId: cls.id, task: a.id, example })}
      active={a.id === openId}
      finished={
        a.startsAt <= now && students.length > 0
          ? `${classProgress(students, a, now).filter((p) => p.standing === "done").length} of ${students.length} finished`
          : undefined
      }
      onCancel={a.startsAt > now && onCancel ? () => onCancel(a.id) : undefined}
    />
  );
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[17px] font-semibold">Assignments</h2>
      <Part title="Coming up">{ahead.map(row)}</Part>
      <Part title="Open now">{open.map(row)}</Part>
      <Part title="Ended">{(all ? ended : ended.slice(0, ENDED_SHOWN)).map(row)}</Part>
      {!all && ended.length > ENDED_SHOWN && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="tabular mt-3 text-[13.5px] font-semibold underline underline-offset-2"
        >
          Show {ended.length - ENDED_SHOWN} older
        </button>
      )}
    </section>
  );
}

const whenOf = (a: Assignment, now: number) =>
  a.startsAt > now
    ? `${shortDay(a.startsAt, a.timeZone)} to ${shortDay(a.dueAt, a.timeZone)}`
    : `${a.dueAt < now ? "Ended" : "Due"} ${shortDay(a.dueAt, a.timeZone)}`;

function Part({ title, children }: { title: string; children: React.ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="text-muted text-[12.5px] font-medium">{title}</h3>
      <ul className="mt-1.5 space-y-0.5">{children}</ul>
    </div>
  );
}

function TaskRow({
  task,
  when,
  href,
  active,
  finished,
  onCancel,
}: {
  task: Assignment;
  when: string;
  href: string;
  active: boolean;
  finished?: string;
  onCancel?: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-[13.5px]">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className="min-w-0 flex-1 hover:underline"
      >
        <span dir="auto" className={cn("block truncate", active ? "font-bold" : "font-medium")}>
          {task.title}
        </span>
        <span className="text-muted tabular block text-[12.5px]">{taskLine(task)}</span>
      </Link>
      <span className="tabular text-right text-[12.5px]">
        <span className="block font-medium">{when}</span>
        {finished && <span className="text-muted block">{finished}</span>}
      </span>
      {onCancel && (
        // A window that asks, not a second click: a slip shouldn't cancel a lesson.
        <AskFirst
          action="Cancel"
          title={`Cancel "${task.title}"?`}
          text="It hasn't started, so no student has seen it. This can't be undone."
          yes="Yes, cancel it"
          no="Keep it"
          onYes={onCancel}
        />
      )}
    </li>
  );
}
