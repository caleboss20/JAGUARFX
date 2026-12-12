"use client";
/**
 * The active plan on the Trade screen (inside the order panel):
 *
 *   - the "Check it" boxes to tick before you enter, with a progress ring
 *   - the other stages (find, manage, exit) folded, one click to read
 *   - live warnings when this order breaks one of your rules
 *
 * No plan active? A one-line invite to make one. Risk per trade has its own
 * check on the Size field. Daily limits set to "lock" are enforced by the
 * paper engine; set to "just warn me", they show here as warnings.
 */
import {
  ArrowRight,
  ChevronDown,
  ListChecks,
  ShieldCheck,
  Target,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PLAN_SECTION } from "@/config/site";
import { cn } from "@/lib/utils";
import { todayStats, usePaperAccount } from "@/features/trade/paper-engine";
import { checkOrder, lossStreak } from "../plan-rules";
import { toggleTick, usePlans } from "../plan-store";
import { useNow } from "../use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { MAPPED_KEY, mappedToday, readMapped } from "@/features/trade/structure-map";

const FOLDED = [
  { field: "steps", title: "Find it" },
  { field: "management", title: "Manage it" },
  { field: "exits", title: "Exit it" },
] as const;

export function PlanPanel({
  riskPercent,
  rewardRisk,
  hasStop,
  symbol,
}: {
  /** The market the order is for (for "map before you trade"). */
  symbol: string;
  riskPercent: number;
  rewardRisk?: number;
  hasStop: boolean;
}) {
  const { plans, activeId, ticks } = usePlans();
  const account = usePaperAccount();
  const now = useNow();
  const [open, setOpen] = useState<string | null>(null);
  const [mappedRaw] = useLocalPref<string>(MAPPED_KEY, "");
  const plan = plans.find((p) => p.id === activeId);

  if (!plan) {
    return (
      <Link
        href="/plan"
        className="border-border hover:border-brand/50 flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-[11px]"
      >
        <Target className="text-brand size-4 shrink-0" />
        <span>
          <b className="font-semibold">No plan yet.</b>{" "}
          <span className="text-muted">Make one in {PLAN_SECTION}: your checklist shows here.</span>
        </span>
      </Link>
    );
  }

  const ticked = ticks[plan.id] ?? [];
  const done = plan.criteria.filter((_, i) => ticked.includes(i)).length;
  const total = plan.criteria.length;
  const warnings = now
    ? checkOrder(plan.risk, {
        riskPercent,
        rewardRisk,
        hasStop,
        now,
        tradesToday: todayStats(account).tradesToday,
        lossToday: todayStats(account).lossUsed,
        profitToday: Math.max(0, todayStats(account).realizedPnl),
        startingBalance: account.startingBalance,
        streak: lossStreak(account.closed),
        mappedToday: mappedToday(readMapped(mappedRaw), symbol, now),
      }).filter((w) => w.id !== "risk" && w.level === "warn") // locks show above the Place button
    : [];

  return (
    <section className="border-border rounded-lg border">
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <Target className="text-muted size-3.5" />
        <Link href="/plan" className="truncate text-[11px] font-semibold hover:underline">
          {plan.name || "Your plan"}
        </Link>
        {total > 0 && <Ring done={done} total={total} />}
      </div>

      {/* Check it: tick before you enter */}
      {total > 0 ? (
        <div className="px-3 pt-2 pb-1">
          <p className="text-muted flex items-center gap-1 text-[10px] font-medium">
            <ListChecks className="size-3.5" /> Enter only if all are true
          </p>
          <ul className="mt-1">
            {plan.criteria.map((c, i) => {
              const on = ticked.includes(i);
              return (
                <li key={i}>
                  <label className="hover:bg-foreground/[0.03] -mx-1 flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleTick(plan.id, i)}
                      className="accent-brand mt-0.5 size-3.5 shrink-0"
                    />
                    <span className={cn(on && "text-muted line-through")}>{c || "…"}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        // Empty checklist: say what it is and how to add one, in plain words.
        <div className="text-muted px-3 pt-1 pb-2.5 text-[10.5px] leading-snug">
          <p>
            No checklist yet. A checklist is a few things you check before every trade, like
            &quot;Is the price moving up?&quot;. You tick them here, so you only enter good trades.
          </p>
          <Link
            href="/plan"
            className="text-brand-ink group mt-1 inline-flex items-center gap-1 font-semibold hover:underline"
          >
            Write my checklist{" "}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      )}

      {/* Rule warnings for THIS order */}
      {warnings.length > 0 && (
        <ul className="space-y-1 px-3 pb-2">
          {warnings.map((w) => (
            <li
              key={w.id}
              className="bg-brand/10 text-brand-ink flex gap-1.5 rounded-md px-2 py-1.5 text-[10px] leading-snug"
            >
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              {w.text}
            </li>
          ))}
        </ul>
      )}

      {/* Your own guardrails, as reminders */}
      {plan.risk.custom.filter(Boolean).length > 0 && (
        <ul className="space-y-0.5 px-3 pb-2">
          {plan.risk.custom.filter(Boolean).map((g, i) => (
            <li key={i} className="text-muted flex gap-1.5 text-[10px] leading-snug">
              <ShieldCheck className="text-brand mt-px size-3.5 shrink-0" />
              {g}
            </li>
          ))}
        </ul>
      )}

      {/* The rest of the plan, folded */}
      <div className="border-border border-t">
        {FOLDED.filter((f) => plan[f.field].length > 0).map((f) => (
          <div key={f.field}>
            <button
              type="button"
              aria-expanded={open === f.field}
              onClick={() => setOpen(open === f.field ? null : f.field)}
              className="text-muted hover:text-foreground flex w-full items-center px-3 py-1.5 text-[10.5px] font-medium"
            >
              {f.title}
              <ChevronDown
                className={cn(
                  "ml-auto size-3.5 transition-transform",
                  open === f.field && "rotate-180",
                )}
              />
            </button>
            {open === f.field && (
              <ol className="list-decimal space-y-0.5 pr-3 pb-2 pl-7 text-[10.5px] leading-snug">
                {plan[f.field].map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ol>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/** "3/4" with a ring that fills as you tick; green when every box is ticked. */
function Ring({ done, total }: { done: number; total: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  const all = done === total;
  return (
    <span
      className={cn(
        "ml-auto flex items-center gap-1 text-[10px] font-semibold",
        all ? "text-profit" : "text-muted",
      )}
      title={`${done} of ${total} boxes ticked`}
    >
      <svg viewBox="0 0 18 18" className="size-4 -rotate-90" aria-hidden>
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke="currentColor"
          opacity={0.2}
          strokeWidth={2.5}
        />
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke={all ? "var(--color-profit)" : "var(--color-brand)"}
          strokeWidth={2.5}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - done / total)}
          strokeLinecap="round"
        />
      </svg>
      {all ? "Ready" : `${done}/${total}`}
    </span>
  );
}

/** One line above the Place button when the checklist isn't complete. */
export function PlanPlaceHint() {
  const { plans, activeId, ticks } = usePlans();
  const plan = plans.find((p) => p.id === activeId);
  if (!plan || plan.criteria.length === 0) return null;
  const done = plan.criteria.filter((_, i) => (ticks[plan.id] ?? []).includes(i)).length;
  if (done === plan.criteria.length) return null;
  return (
    <p className="text-brand-ink mb-2 text-center text-[10px]">
      {done} of {plan.criteria.length} checklist boxes ticked. Sure this is a plan trade?
    </p>
  );
}
