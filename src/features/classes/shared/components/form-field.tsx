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

/** Takes the person to the first answer that needs another look, once the problems are drawn. */
export const goToFirstProblem = (form: HTMLFormElement) =>
  requestAnimationFrame(() =>
    form.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')?.focus(),
  );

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
      // Lets the form take the mentor here: a group can't be "invalid" by itself.
      data-problem={problem ? true : undefined}
      tabIndex={problem ? -1 : undefined}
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

/** On or off, with the words beside it read out by a screen reader. */
export function Switch({
  on,
  label,
  onClick,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "focus-visible:outline-brand relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
        on ? "bg-brand" : "bg-foreground/20",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]",
          on ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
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

/** One of a few answers, each with a line that explains it. */
export function Choice({
  on,
  title,
  text,
  onClick,
}: {
  on: boolean;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-xl border px-4 py-3 text-left transition-colors",
        on ? "border-foreground bg-surface-raised dark:bg-surface" : "border-border",
      )}
    >
      <span className="block text-[14px] font-semibold">{title}</span>
      <span className="text-muted mt-0.5 block text-[12.5px] leading-snug">{text}</span>
    </button>
  );
}
