"use client";
/**
 * "Ready for real money?": six honest checks of your practice record, each
 * passed or not, with what to do next. Never a green light to risk money you
 * need; at best "start small".
 */
import { Check } from "lucide-react";
import { useMemo } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { cn } from "@/lib/utils";
import type { PaperAccountInfo } from "@/features/trade/paper-engine";
import type { TradeCheck } from "../jaguar-score";
import { readiness } from "../readiness";

export function ReadyCard({
  checks,
  startingBalance,
  accounts,
  now,
}: {
  checks: TradeCheck[];
  startingBalance: number;
  accounts: PaperAccountInfo[];
  now: number;
}) {
  const r = useMemo(
    () =>
      readiness({
        checks,
        startingBalance,
        graduated: accounts.some((a) => a.wild?.graduatedAt || a.wild?.apex),
        wildRunning: accounts.some(
          (a) => a.wild && !a.wild.apex && !a.wild.blownAt && !a.wild.graduatedAt,
        ),
        now,
      }),
    [checks, startingBalance, accounts, now],
  );

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-semibold">Ready for real money?</h2>
            <InfoTip title="Ready for real money?">
              Six checks of what you actually did in Jaguar on this account: how long you
              practised, how you handled money that felt real, your rules, your results, your
              losses and luck. It isn&apos;t financial advice, and passing doesn&apos;t mean you
              will win. It means your practice looks like a trader&apos;s, not a gambler&apos;s.
            </InfoTip>
          </div>
          <p className="mt-1 text-[14px] font-medium">{r.headline}</p>
        </div>
        <ol className="flex gap-1" aria-label={`${r.passed} of ${r.items.length} passed`}>
          {r.items.map((i, n) => (
            <li
              key={i.id}
              className={cn(
                "h-2 w-7 rounded-full",
                n < r.passed ? "bg-brand" : "bg-foreground/[0.08]",
              )}
            />
          ))}
        </ol>
      </div>

      <ul className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2">
        {r.items.map((i) => (
          <li key={i.id} className="flex gap-2.5">
            <span
              className={cn(
                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
                i.ok ? "bg-brand" : "border-border border",
              )}
            >
              {i.ok && <Check className="size-3 text-white" strokeWidth={3} aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold">
                {i.title}
                <span className="sr-only">{i.ok ? " (passed)" : " (not yet)"}</span>
              </p>
              <p className="text-muted text-[12.5px] leading-snug">{i.detail}</p>
              {i.how && <p className="mt-0.5 text-[12.5px] leading-snug">{i.how}</p>}
            </div>
          </li>
        ))}
      </ul>

      <p className="text-muted border-border mt-4 border-t pt-3 text-[12px] leading-relaxed">
        {r.verdict === "ready"
          ? "When you start, use the smallest size your broker allows and only money you can afford to lose. Real money feels different: expect your first month to be harder than here."
          : "Practice here costs nothing. Every check you pass here is a mistake you won't pay for with real money."}
      </p>
    </section>
  );
}
