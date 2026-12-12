"use client";
/**
 * Your whole plan beside the chart on the Trade screen (opened with the
 * Plan icon in the strip at the right edge), so you can read it while you look for a
 * trade, without leaving the chart:
 *
 *   name · Active                                   [Edit]
 *   Today: trades 1 / 3 · loss $40 / $300
 *   1. Find it    the steps on the chart
 *   2. Check it   the boxes to tick (the same ticks as the order panel)
 *   3. Manage it  4. Exit it
 *   Your rules, notes, example charts
 *   [I've read my plan]  Read today.
 *
 * Read-only on purpose: editing lives in Strategy (/plan), one click away.
 */
import { CircleCheck, Pencil, Target, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PictureViewer } from "@/components/ui/picture-viewer";
import { PLAN_SECTION } from "@/config/site";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { todayStats, useDailyLimits, usePaperAccount } from "@/features/trade/paper-engine";
import { toggleTick, updatePlan, usePlans } from "../plan-store";
import { useNow } from "../use-now";
import { cleanStepPictures } from "../plan-steps";

export function PlanSidePanel({
  onClose,
  bare = false,
}: {
  onClose: () => void;
  /** Inside the tabbed side panel: no header of its own (the tabs are the header). */
  bare?: boolean;
}) {
  const { plans, activeId, ticks } = usePlans();
  const account = usePaperAccount();
  const limits = useDailyLimits();
  const now = useNow();
  const plan = plans.find((p) => p.id === activeId);
  const [big, setBig] = useState<number | null>(null);

  const header = bare ? null : (
    <div className="border-border flex h-11 shrink-0 items-center gap-2 border-b px-3">
      <Target className="text-muted size-4" />
      <p className="text-[12.5px] font-semibold">My plan</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close my plan"
        title="Close"
        className="text-muted hover:text-foreground hover:bg-foreground/5 ml-auto grid size-7 place-items-center rounded-md"
      >
        <X className="size-4" />
      </button>
    </div>
  );

  if (!plan) {
    return (
      <div className="flex h-full flex-col">
        {header}
        <div className="p-4 text-[12.5px] leading-relaxed">
          <p className="font-semibold">You don&apos;t have an active plan yet.</p>
          <p className="text-muted mt-1">
            A plan is how you trade, written down: where you look on the chart, what must be true
            before you enter, and when you get out. Make one and it shows here while you trade.
          </p>
          <Link
            href="/plan"
            className="bg-brand text-brand-foreground mt-3 inline-flex h-8 items-center rounded-md px-3 text-[12px] font-semibold"
          >
            Make my plan in {PLAN_SECTION}
          </Link>
        </div>
      </div>
    );
  }

  const ticked = ticks[plan.id] ?? [];
  const today = todayStats(account);
  const readDays =
    plan.reviewedAt !== undefined && now
      ? Math.max(0, Math.floor((now - plan.reviewedAt) / 86_400_000))
      : undefined;
  const r = plan.risk;
  const rules = [
    r.riskPerTradePct > 0 && `Risk at most ${r.riskPerTradePct}% on one trade`,
    r.maxTradesPerDay > 0 && `At most ${r.maxTradesPerDay} trades a day`,
    r.dailyLossPct > 0 && `Stop for the day after losing ${r.dailyLossPct}%`,
    r.minRewardRisk > 0 && `Only take trades that pay at least ${r.minRewardRisk}× the risk`,
    r.breakAfterLosses > 0 &&
      `Take a ${r.breakMinutes}-minute break after ${r.breakAfterLosses} losses in a row`,
    r.requireStop && "Every trade has a stop loss",
    r.sessions.length > 0 && `Trade only in: ${r.sessions.join(", ")}`,
    ...r.custom,
  ].filter(Boolean) as string[];

  return (
    <div className="flex h-full flex-col">
      {header}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              <span className="truncate">{plan.name || "Your plan"}</span>
              <span className="bg-brand/15 text-brand-ink shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                Active
              </span>
            </p>
            {plan.summary && <p className="text-muted text-[11.5px]">{plan.summary}</p>}
          </div>
          <Link
            href="/plan"
            title={`Edit this plan in ${PLAN_SECTION}`}
            className="border-border hover:bg-foreground/[0.04] flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] font-medium"
          >
            <Pencil className="size-3" /> Edit
          </Link>
        </div>

        {/* Today, against your limits */}
        <div className="bg-foreground/[0.03] mt-3 grid grid-cols-2 gap-2 rounded-lg p-2.5">
          <Meter
            label="Trades today"
            value={`${today.tradesToday}${Number.isFinite(limits.maxTrades) ? ` / ${limits.maxTrades}` : ""}`}
          />
          <Meter
            label="Lost today"
            value={`${formatMoney(today.lossUsed)}${Number.isFinite(limits.lossLimit) ? ` / ${formatMoney(limits.lossLimit)}` : ""}`}
          />
        </div>

        <Stage
          n={1}
          title="Find it"
          hint="What you do on the chart"
          items={plan.steps}
          pictures={cleanStepPictures(plan.stepPictures, plan.steps.length)}
          numbered
        />

        <section className="mt-4">
          <StageTitle n={2} title="Check it" hint="Enter only if all are true" />
          {plan.criteria.length ? (
            <ul className="mt-1.5 space-y-0.5">
              {plan.criteria.map((c, i) => {
                const on = ticked.includes(i);
                return (
                  <li key={i}>
                    <label className="hover:bg-foreground/[0.03] flex cursor-pointer gap-2 rounded-md px-1 py-1 text-[12px] leading-snug">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggleTick(plan.id, i)}
                        className="accent-brand mt-0.5 size-3.5 shrink-0"
                      />
                      <span className={cn(on && "text-muted line-through")}>{c}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty />
          )}
        </section>

        <Stage n={3} title="Manage it" hint="While the trade is open" items={plan.management} />
        <Stage n={4} title="Exit it" hint="When you get out" items={plan.exits} />

        {rules.length > 0 && (
          <section className="mt-4">
            <p className="text-[12px] font-semibold">Your rules</p>
            <ul className="mt-1 space-y-1">
              {rules.map((rule, i) => (
                <li key={i} className="text-muted flex gap-2 text-[11.5px] leading-snug">
                  <span className="bg-foreground/30 mt-1.5 size-1 shrink-0 rounded-full" />
                  {rule}
                </li>
              ))}
            </ul>
          </section>
        )}

        {plan.notes.trim() && (
          <section className="mt-4">
            <p className="text-[12px] font-semibold">Notes</p>
            <p className="text-muted mt-1 text-[11.5px] leading-relaxed whitespace-pre-wrap">
              {plan.notes}
            </p>
          </section>
        )}

        {plan.examples.length > 0 && (
          <section className="mt-4">
            <p className="text-[12px] font-semibold">Example charts</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {plan.examples.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setBig(i)}
                  aria-label={`See example ${i + 1} big`}
                  className="cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- small data URLs from this browser */}
                  <img
                    src={src}
                    alt={`Example ${i + 1}`}
                    className="border-border aspect-video w-full rounded-md border object-cover"
                  />
                </button>
              ))}
            </div>
            {big !== null && plan.examples[big] && (
              <PictureViewer
                pictures={plan.examples}
                index={big}
                onIndex={setBig}
                onClose={() => setBig(null)}
              />
            )}
          </section>
        )}

        <div className="border-border mt-5 border-t pt-3">
          <button
            type="button"
            onClick={() => updatePlan(plan.id, { reviewedAt: Date.now() })}
            className="bg-brand text-brand-foreground flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[12px] font-semibold hover:opacity-90"
          >
            <CircleCheck className="size-3.5" /> I&apos;ve read my plan
          </button>
          <p className="text-muted mt-1.5 text-center text-[11px]">
            {readDays === undefined
              ? "Read it before you trade. It takes a minute."
              : readDays === 0
                ? "Read today. Good habit."
                : `Last read ${readDays} day${readDays > 1 ? "s" : ""} ago.`}
          </p>
        </div>
      </div>
    </div>
  );
}

function Meter({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="tabular text-[12.5px] font-semibold">{value}</p>
      <p className="text-muted text-[10.5px]">{label}</p>
    </div>
  );
}

function StageTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="text-[12px] font-semibold">
        {n}. {title}
      </span>
      <span className="text-muted text-[10.5px]">{hint}</span>
    </p>
  );
}

function Stage(props: {
  n: number;
  title: string;
  hint: string;
  items: string[];
  /** A picture per item ("" = none): the plan's step pictures. */
  pictures?: string[];
  numbered?: boolean;
}) {
  const pictures = props.pictures ?? [];
  const withPictures = pictures.map((src, i) => ({ src, i })).filter((x) => x.src);
  const [big, setBig] = useState<number | null>(null);
  return (
    <section className="mt-4">
      <StageTitle n={props.n} title={props.title} hint={props.hint} />
      {props.items.length ? (
        <ol className="mt-1.5 space-y-1">
          {props.items.map((s, i) => (
            <li key={i} className="flex gap-2 text-[12px] leading-snug">
              {props.numbered ? (
                <span className="bg-foreground/[0.06] text-muted grid size-4 shrink-0 place-items-center rounded-full text-[9.5px] font-semibold">
                  {i + 1}
                </span>
              ) : (
                <span className="bg-foreground/30 mt-1.5 size-1 shrink-0 rounded-full" />
              )}
              <span className="min-w-0 flex-1">
                {s}
                {pictures[i] && (
                  <button
                    type="button"
                    onClick={() => setBig(withPictures.findIndex((x) => x.i === i))}
                    aria-label={`See the picture for step ${i + 1}`}
                    className="border-border mt-1 block h-16 w-full cursor-zoom-in overflow-hidden rounded border"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                    <img
                      src={pictures[i]}
                      alt={`Step ${i + 1}`}
                      className="size-full object-cover"
                    />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <Empty />
      )}
      {big !== null && withPictures.length > 0 && (
        <PictureViewer
          pictures={withPictures.map((x) => x.src)}
          index={Math.max(0, big)}
          onIndex={setBig}
          onClose={() => setBig(null)}
        />
      )}
    </section>
  );
}

function Empty() {
  return <p className="text-muted/70 mt-1 text-[11.5px]">Nothing here yet. Add it with Edit.</p>;
}
