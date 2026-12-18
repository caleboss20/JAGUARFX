/** The pieces the class forms are made of: a label, something to fill in, then a hint or what's wrong. */
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const FIELD_BOX =
  "border-border bg-surface text-foreground focus:border-brand w-full rounded-lg border px-3.5 text-[14px] transition-colors outline-none dark:[color-scheme:dark]";

type FieldText = { id: string; label: string; hint?: string; problem?: string; className?: string };

function Labelled({
  id,
  label,
  hint,
  problem,
  className,
  children,
}: FieldText & { children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {children}
      <Note id={id} hint={hint} problem={problem} />
    </div>
  );
}

function Note({ id, hint, problem }: Pick<FieldText, "id" | "hint" | "problem">) {
  if (!hint && !problem) return null;
  return (
    <p
      id={`${id}-note`}
      className={cn("mt-1.5 text-[12px]", problem ? "text-brand-ink font-medium" : "text-muted")}
    >
      {problem ?? hint}
    </p>
  );
}

/** What every box shares: its look, and what a screen reader is told when it's wrong. */
const boxProps = ({ id, hint, problem }: FieldText, look: string) => ({
  id,
  "aria-invalid": !!problem,
  "aria-describedby": hint || problem ? `${id}-note` : undefined,
  className: cn(FIELD_BOX, "mt-1.5", look, problem && "border-brand"),
});

export function Field({
  label,
  hint,
  problem,
  className,
  id,
  ...props
}: ComponentProps<"input"> & FieldText) {
  const text = { id, label, hint, problem, className };
  return (
    <Labelled {...text}>
      <input {...boxProps(text, "tabular h-11")} {...props} />
    </Labelled>
  );
}

export function TextArea({
  label,
  hint,
  problem,
  className,
  id,
  ...props
}: ComponentProps<"textarea"> & FieldText) {
  const text = { id, label, hint, problem, className };
  return (
    <Labelled {...text}>
      <textarea {...boxProps(text, "block resize-none py-2.5 leading-relaxed")} {...props} />
    </Labelled>
  );
}

export function Select({
  label,
  hint,
  problem,
  className,
  id,
  ...props
}: ComponentProps<"select"> & FieldText) {
  const text = { id, label, hint, problem, className };
  return (
    <Labelled {...text}>
      <select {...boxProps(text, "h-11")} {...props} />
    </Labelled>
  );
}

/** Several answers under one question, read out together by a screen reader. */
export function Group({
  id,
  label,
  hint,
  problem,
  className,
  children,
}: FieldText & { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={hint || problem ? `${id}-note` : undefined}
      className={className}
    >
      <p id={`${id}-label`} className="text-[13px] font-semibold">
        {label}
      </p>
      {children}
      <Note id={id} hint={hint} problem={problem} />
    </div>
  );
}

/** A small round button that is on or off. */
export function Pill({ on, className, ...props }: ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        "tabular h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        on
          ? "border-foreground bg-foreground text-background"
          : "border-border text-muted hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
