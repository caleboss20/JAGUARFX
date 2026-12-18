"use client";

/**
 * The comeback plan on the Dashboard, shown for 14 days after a Wild or Apex
 * account is blown or a challenge fails (comeback.ts).
 *
 *   Before you start: what most likely did it (from that account's own
 *   trades), and the plan: a pause, the next 10 trades at a smaller risk with
 *   a stop on each, then your normal size. "Start my comeback" or "Not now".
 *   While it runs: trade N of 10, and how many kept to the plan.
 *   Finished: the calm, factual result, and Close.
 *
 * Advice only: nothing is locked, and the order ticket only offers the
 * plan's risk (comeback-note.tsx).
 */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { COMEBACK_TRADES, setbackWord } from "../comeback";
import { useComeback } from "../use-comeback";

const DAY = 86_400_000;

function ago(at: number, now: number) {
  const days = Math.round((now - at) / DAY);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

export function ComebackCard({ now }: { now: number }) {
  const c = useComeback();
  const [confirmEnd, setConfirmEnd] = useState(false);
  if (!c || !now) return null;
  const { setback, causes, suggestedRisk, plan, progress } = c;
  const what = `${setback.accountName} (${setbackWord(setback.kind)})`;
  const happened = setback.kind === "challenge" ? "failed" : "was blown";

  if (plan && progress?.finished)
    return (
      <section className="border-border bg-surface rounded-2xl border p-5">
        <h2 className="font-semibold">Comeback plan: done</h2>
        <p className="text-muted mt-1 text-[13px] leading-5">
          You took your {COMEBACK_TRADES} trades at {plan.riskPct}% risk.{" "}
          <span className="text-foreground tabular font-medium">
            {progress.kept} of {COMEBACK_TRADES}
          </span>{" "}
          kept to the plan (a stop, and the planned size or smaller).{" "}
          {progress.kept >= COMEBACK_TRADES - 1
            ? "That's the habit that keeps an account alive. Go back to your normal size when you're ready, one step at a time."
            : "Worth a look in the journal before you size up again: the trades that didn't keep to it say what to work on."}
        </p>
        <button
          type="button"
          onClick={c.close}
          className="border-border hover:bg-surface-raised mt-3 rounded-lg border px-3 py-1.5 text-[13px] font-medium"
        >
          Close
        </button>
      </section>
    );

  if (plan && progress)
    return (
      <section className="border-border bg-surface rounded-2xl border p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">Your comeback plan</h2>
          <span className="text-muted text-[12.5px]">
            After {setback.accountName} {happened}
          </span>
        </div>
        <p className="text-muted mt-1 text-[13px]">
          {COMEBACK_TRADES} trades at {plan.riskPct}% risk, each with a stop. Then your normal size.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <div
            className="bg-surface-raised h-2 flex-1 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={COMEBACK_TRADES}
            aria-valuenow={progress.done}
            aria-label="Comeback trades taken"
          >
            <div
              className="bg-brand h-full rounded-full"
              style={{ width: `${(progress.done / COMEBACK_TRADES) * 100}%` }}
            />
          </div>
          <span className="tabular text-[13px] font-medium">
            {progress.done} of {COMEBACK_TRADES}
          </span>
        </div>
        <p className="text-muted mt-2 text-[12.5px]">
          {progress.done === 0 ? (
            "Your first comeback trade is the next one you take."
          ) : (
            <>
              <span className="text-foreground tabular font-medium">{progress.kept}</span> of{" "}
              {progress.done} kept to the plan.
            </>
          )}
        </p>
        {confirmEnd ? (
          <p className="mt-3 text-[12.5px]">
            End the plan before {COMEBACK_TRADES} trades?{" "}
            <button type="button" onClick={c.close} className="font-semibold underline">
              Yes, end it
            </button>{" "}
            <button
              type="button"
              onClick={() => setConfirmEnd(false)}
              className="text-muted hover:text-foreground underline"
            >
              Keep going
            </button>
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmEnd(true)}
            className="text-muted hover:text-foreground mt-3 text-[12.5px] underline"
          >
            End the plan
          </button>
        )}
      </section>
    );

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <h2 className="font-semibold">A comeback plan</h2>
      <p className="text-muted mt-1 text-[13px] leading-5">
        {what} {happened} {ago(setback.at, now)}. It happens to most traders, often more than once.
        What matters now is the next few trades, not winning it back fast.
      </p>

      {causes.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[13px] font-semibold">What most likely did it</h3>
          <ul className="mt-1.5 space-y-1.5">
            {causes.map((cause) => (
              <li key={cause.id} className="text-muted flex gap-2 text-[13px] leading-5">
                <span className="bg-foreground/40 mt-2 size-1 shrink-0 rounded-full" aria-hidden />
                <span>{cause.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <h3 className="text-[13px] font-semibold">The plan</h3>
        <ol className="mt-1.5 space-y-1.5 text-[13px] leading-5">
          {[
            "Take a break before the next trade: a day off resets the urge to win it back.",
            `Your next ${COMEBACK_TRADES} trades at ${suggestedRisk}% risk, each with a stop loss. Small enough that losing all ${COMEBACK_TRADES} wouldn't hurt much.`,
            "Then go back to your normal size, one step at a time.",
          ].map((step, i) => (
            <li key={step} className="flex gap-2">
              <span className="text-muted tabular w-4 shrink-0">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => c.start(suggestedRisk)}
          className={cn(
            "bg-brand rounded-lg px-3.5 py-2 text-[13px] font-semibold text-white",
            "hover:bg-brand/90",
          )}
        >
          Start my comeback ({suggestedRisk}% risk)
        </button>
        <button
          type="button"
          onClick={c.close}
          className="text-muted hover:text-foreground text-[13px] underline"
        >
          Not now
        </button>
      </div>
      <p className="text-muted mt-2 text-[11.5px]">
        Advice, not a lock: the order ticket will offer {suggestedRisk}% and remind you of the plan.
      </p>
    </section>
  );
}
