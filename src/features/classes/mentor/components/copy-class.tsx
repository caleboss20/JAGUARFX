"use client";
/** The same class for a new group, under the class's settings. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LIMITS, type MentorClass } from "../../shared/rules/class-rules";
import { cleanText, hasLink } from "../../shared/rules/class-text";
import { dateIn } from "../../shared/rules/class-time";
import { Field } from "../../shared/components/form-field";
import { LIFTED_CARD } from "./how-it-works";
import { cn } from "@/lib/utils";

/**
 * Settings and assignments go along, moved to the new first day. Students and the invite
 * don't.
 */
export function CopyClass({
  cls,
  now,
  onCopy,
}: {
  cls: MentorClass;
  now: number;
  onCopy: (name: string, firstDay: string) => void;
}) {
  const today = dateIn(now, cls.timeZone);
  const [name, setName] = useState("");
  const [firstDay, setFirstDay] = useState(today);
  const [tried, setTried] = useState(false);
  const clean = cleanText(name);
  const problems = {
    name:
      clean.length < LIMITS.name.min || clean.length > LIMITS.name.max
        ? "Use 2 to 40 letters."
        : hasLink(clean)
          ? "Leave web addresses out."
          : undefined,
    firstDay: firstDay >= today ? undefined : "Pick today or a later day.",
  };
  const count = cls.assignments.length;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!problems.name && !problems.firstDay) onCopy(clean, firstDay);
      }}
      className="@container mx-auto max-w-5xl"
    >
      <section className={cn(LIFTED_CARD, "p-6")}>
        <h2 className="text-[17px] font-semibold tracking-tight">Copy this class</h2>
        <p className="text-muted tabular mt-0.5 text-[13.5px]">
          For a new group: the same settings
          {count > 0 &&
            ` and ${count} ${count === 1 ? "assignment" : "assignments"}, with the same days between them`}
          . Its own link and code, and no students yet.
        </p>
        <div className="mt-5 grid gap-4 @lg:grid-cols-2">
          <Field
            id="copy-name"
            label="Name of the new class"
            dir="auto"
            maxLength={LIMITS.name.max}
            placeholder={`${cls.name.slice(0, LIMITS.name.max - 2)} 2`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            problem={tried ? problems.name : undefined}
          />
          {count > 0 && (
            <Field
              id="copy-first-day"
              label="First assignment starts"
              type="date"
              min={today}
              value={firstDay}
              onChange={(e) => setFirstDay(e.target.value)}
              problem={tried ? problems.firstDay : undefined}
            />
          )}
        </div>
        <Button type="submit" variant="secondary" className="mt-5 h-11 px-6">
          Copy class
        </Button>
      </section>
    </form>
  );
}
