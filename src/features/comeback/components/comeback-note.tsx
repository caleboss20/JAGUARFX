"use client";

/**
 * The comeback plan in the order ticket, while the plan runs (comeback.ts):
 *
 *   on plan:   one quiet line, "Comeback plan: trade 4 of 10 at 0.5% risk."
 *   over it:   "Your comeback plan says 0.5% ... This order risks 1.2%."
 *              with "Use 0.5%" in one click and "I'm sure" to hide it.
 *
 * Advice only: it never blocks the order.
 */
import { useState } from "react";
import { COMEBACK_TRADES, overComebackRisk } from "../comeback";
import { useComeback } from "../use-comeback";

export function ComebackNote({
  riskPercent,
  onRiskPercent,
}: {
  riskPercent: number | undefined;
  onRiskPercent: (pct: number) => void;
}) {
  const c = useComeback();
  // Hidden for this exact risk only: a different size asks again.
  const [hiddenFor, setHiddenFor] = useState<number | null>(null);
  if (!c?.plan || !c.progress || c.progress.finished) return null;
  const { plan, progress } = c;
  const next = progress.done + 1;

  if (!overComebackRisk(plan, riskPercent) || hiddenFor === riskPercent)
    return (
      <p className="text-muted mb-2 text-center text-[10px]">
        Comeback plan: trade <span className="tabular">{next}</span> of {COMEBACK_TRADES} at{" "}
        {plan.riskPct}% risk.
      </p>
    );

  return (
    <div
      role="status"
      className="border-border bg-foreground/[0.03] mb-2.5 rounded-md border px-2.5 py-2 text-[10.5px] leading-snug"
    >
      <p className="font-semibold">Your comeback plan says {plan.riskPct}% risk for this trade.</p>
      <p className="text-muted mt-0.5">
        This order risks <span className="tabular text-foreground">{riskPercent}%</span>. Trade{" "}
        {next} of {COMEBACK_TRADES}: small and steady is how the next account lasts.
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => onRiskPercent(plan.riskPct)}
          className="text-foreground font-semibold underline"
        >
          Use {plan.riskPct}%
        </button>
        <button
          type="button"
          onClick={() => setHiddenFor(riskPercent ?? null)}
          className="text-muted hover:text-foreground underline"
        >
          I&apos;m sure
        </button>
      </div>
    </div>
  );
}
