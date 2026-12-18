/**
 * The line at the top of every class page: where you are, with a link back to
 * each step before it, and on the right the other classes to jump to.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../class-places";
import type { MentorClass } from "../rules/class-rules";

export type Step = { label: string; href: string };

export function ClassTrail({
  back,
  here,
  classes = [],
  openId,
  example = false,
}: {
  /** The steps before this one, the first one first. */
  back: Step[];
  here: string;
  classes?: MentorClass[];
  openId?: string;
  example?: boolean;
}) {
  const last = back.at(-1);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <nav aria-label="Where you are" className="flex min-w-0 items-center gap-3 text-[13.5px]">
        {last && (
          <Link
            href={last.href}
            className="bg-surface-raised hover:bg-foreground/10 shrink-0 rounded-full px-4 py-2 font-semibold transition-colors"
          >
            Back
          </Link>
        )}
        <ol className="flex min-w-0 items-center gap-2">
          {back.map((step) => (
            <li key={step.href} className="flex min-w-0 items-center gap-2">
              <Link
                href={step.href}
                dir="auto"
                className="text-muted hover:text-foreground max-w-44 truncate"
              >
                {step.label}
              </Link>
              <span aria-hidden className="text-muted">
                /
              </span>
            </li>
          ))}
          <li aria-current="page" dir="auto" className="max-w-56 truncate font-semibold">
            {here}
          </li>
        </ol>
      </nav>
      {classes.length > 1 && (
        <nav aria-label="Your classes" className="flex min-w-0 flex-wrap gap-1.5">
          {classes.map((c) => (
            <Link
              key={c.id}
              href={addressOf({ at: "class", classId: c.id, example })}
              aria-current={c.id === openId ? "page" : undefined}
              dir="auto"
              className={cn(
                "max-w-48 truncate rounded-full px-4 py-2 text-[13px] font-medium transition-colors",
                c.id === openId
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted hover:text-foreground",
              )}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
