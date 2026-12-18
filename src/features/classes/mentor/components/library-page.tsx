"use client";
/** The mentor's saved assignments, each ready to use in any of their classes. */
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import type { MentorClass } from "../../shared/rules/class-rules";
import type { TaskTemplate } from "../task-library";
import { FLAT_CARD } from "../../shared/components/figures";
import { RuleList } from "./rule-list";
import { taskLine } from "../../shared/components/words";

export function LibraryPage({
  library,
  classes,
  onRemove,
}: {
  library: TaskTemplate[];
  classes: MentorClass[];
  onRemove: (id: string) => void;
}) {
  return (
    <div className="@container space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight">
          Assignment library
        </h1>
        <p className="text-muted mt-1 text-[14px]">
          Assignments you saved, ready for any class. Only you see them.
        </p>
      </header>
      {library.length === 0 ? (
        <p className={cn(FLAT_CARD, "text-muted px-6 py-14 text-center text-[14px]")}>
          Nothing saved yet. Open an assignment in a class and press Save to library.
        </p>
      ) : (
        <ul className="grid gap-5 @2xl:grid-cols-2">
          {library.map((t) => (
            <Template key={t.id} t={t} classes={classes} onRemove={() => onRemove(t.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Template({
  t,
  classes,
  onRemove,
}: {
  t: TaskTemplate;
  classes: MentorClass[];
  onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <li className={cn(FLAT_CARD, "flex min-w-0 flex-col p-6")}>
      <p dir="auto" className="text-[17px] font-semibold break-words">
        {t.title}
      </p>
      <p className="text-muted tabular mt-0.5 text-[13px]">{taskLine(t)}</p>
      <div className="mt-4">
        <RuleList rules={t} />
      </div>
      {t.questions.length > 0 && (
        <p className="text-muted tabular mt-3 text-[13px]">
          {t.questions.length} {t.questions.length === 1 ? "question" : "questions"} before each
          trade
        </p>
      )}
      {/* Pushes the buttons to the bottom, with a gap however long the text is. */}
      <div className="min-h-5 grow" />
      <div className="border-border flex flex-wrap items-center gap-2 border-t pt-4">
        <span className="text-[13px] font-semibold">Use in</span>
        {classes.map((c) => (
          <ButtonLink
            key={c.id}
            href={addressOf({ at: "class", classId: c.id, use: t.id, example: false })}
            variant="secondary"
            className="h-9 max-w-48"
          >
            <span dir="auto" className="truncate">
              {c.name}
            </span>
          </ButtonLink>
        ))}
        {classes.length === 0 && <span className="text-muted text-[13px]">no class yet</span>}
        <button
          type="button"
          onClick={() => (asking ? onRemove() : setAsking(true))}
          onBlur={() => setAsking(false)}
          className="text-muted ml-auto text-[13px] font-medium underline underline-offset-2"
        >
          {asking ? "Yes, remove it" : "Remove"}
        </button>
      </div>
    </li>
  );
}
