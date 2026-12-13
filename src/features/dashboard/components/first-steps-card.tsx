"use client";
/**
 * "Your first three steps" on a new account's Dashboard (first-steps.ts).
 * Words and step numbers only, no icons (the founder's rule, 13 Dec 2026):
 * a finished step's number fills in and says "Done".
 *
 * It goes away for good once all three are done, or when you hide it. Shown
 * only once the page is running in the browser, where your data lives.
 */
import Link from "next/link";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useNow } from "@/features/plan/use-now";
import { usePlans } from "@/features/plan/plan-store";
import { useReviews } from "@/features/journal/journal-store";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { FIRST_STEPS, FIRST_STEPS_PREF, firstStepsDone } from "../first-steps";

export function FirstStepsCard() {
  const hydrated = useNow() > 0;
  const { plans } = usePlans();
  const account = usePaperAccount();
  const reviews = useReviews();
  const [state, setState] = useLocalPref<string>(FIRST_STEPS_PREF, "");

  const done = firstStepsDone({
    plans,
    trades: [...account.positions, ...account.closed],
    reviews,
  });
  const count = FIRST_STEPS.filter((s) => done[s.id]).length;
  const allDone = count === FIRST_STEPS.length;

  // All three done: remember it, so the card never comes back.
  useEffect(() => {
    if (hydrated && allDone && state === "") setState("done");
  }, [hydrated, allDone, state, setState]);

  if (!hydrated || allDone || state !== "") return null;
  const next = FIRST_STEPS.find((s) => !done[s.id]);

  return (
    <section
      aria-labelledby="first-steps"
      className="border-border bg-surface rounded-2xl border p-5"
    >
      <div className="flex items-baseline gap-3">
        <h2 id="first-steps" className="text-[16px] font-semibold tracking-tight">
          Your first three steps
        </h2>
        <span className="text-muted tabular text-[12.5px]">
          {count} of {FIRST_STEPS.length} done
        </span>
        <button
          type="button"
          onClick={() => setState("hidden")}
          className="text-muted hover:text-foreground ml-auto text-[12.5px]"
        >
          Hide
        </button>
      </div>
      <p className="text-muted mt-0.5 text-[12.5px]">
        Jaguar has a lot in it. Start here: three steps, about ten minutes.
      </p>

      <ol className="mt-4 space-y-3">
        {FIRST_STEPS.map((step, i) => {
          const finished = done[step.id];
          const isNext = step.id === next?.id;
          return (
            <li key={step.id} className="flex items-start gap-3">
              <span
                aria-hidden
                className={cn(
                  "tabular grid size-7 shrink-0 place-items-center rounded-full border text-[12.5px] font-semibold",
                  finished
                    ? "bg-brand border-brand text-white"
                    : isNext
                      ? "border-brand text-brand-ink"
                      : "border-border text-muted",
                )}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-[13.5px] font-medium",
                    finished && "text-muted line-through decoration-1",
                  )}
                >
                  {step.title}
                </p>
                {!finished && <p className="text-muted text-[12.5px] leading-snug">{step.why}</p>}
              </div>
              {finished ? (
                <span className="text-muted shrink-0 pt-0.5 text-[12.5px]">
                  Done<span className="sr-only">: {step.title}</span>
                </span>
              ) : (
                <Link
                  href={step.href}
                  className={cn(
                    "shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold",
                    isNext
                      ? "bg-brand text-white"
                      : "border-border hover:bg-foreground/5 border font-medium",
                  )}
                >
                  {step.action}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
