"use client";
/**
 * Mirror (/mirror, and /real/mirror for broker trades): "trading is a
 * reflection of you". What your own trades say about you, in plain words:
 *
 *   This week      trades, result, and the ONE thing to work on next
 *   Who you are    Patience, Discipline, Calm, Consistency (0 to 100),
 *                  against a month ago
 *   Your habits    each with its numbers, what it cost, and one thing to try
 *   You do well    so it isn't only bad news
 *
 * The maths is in mirror.ts; reviews (feelings, plan followed) make it sharper.
 */
import { Lightbulb, ScanFace, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNow } from "@/features/plan/use-now";
import { useReviews } from "@/features/journal/journal-store";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useScope } from "@/features/real/scope";
import { AdjustmentsCard } from "./components/adjustments-card";
import { DisciplineChart } from "./components/discipline-chart";
import { TiltCard } from "./components/tilt-card";
import { PartsVsFullCard } from "./components/parts-vs-full-card";
import { PastSelfCard } from "./components/past-self-card";
import { HabitCosts } from "./components/habit-costs";
import { MirrorExtras } from "./components/mirror-extras";
import { habits, strengths, traitReasons, traits, type MirrorTrade, type Traits } from "./mirror";

const DAY = 86_400_000;
const TRAITS: { key: keyof Traits; name: string; about: string }[] = [
  { key: "patience", name: "Patience", about: "Letting winners run, not holding on to losers." },
  {
    key: "discipline",
    name: "Discipline",
    about: "A stop on every trade, never moved away, the plan followed.",
  },
  {
    key: "calm",
    name: "Calm",
    about: "No trading straight after a loss, no fourth and fifth trades a day.",
  },
  { key: "consistency", name: "Consistency", about: "Risking about the same on every trade." },
];

export function MirrorPage() {
  const { closed } = usePaperAccount();
  const reviews = useReviews();
  const now = useNow();
  const real = useScope().kind === "real";
  const trades = closed as MirrorTrade[];

  const data = useMemo(() => {
    if (!now) return null;
    const since = (days: number, until = now) =>
      trades.filter((t) => t.closedAt > until - days * DAY && t.closedAt <= until);
    const week = since(7);
    const month = since(30);
    const lastMonth = since(30, now - 30 * DAY);
    const recent = month.length >= 5 ? month : trades;
    const focus = habits(recent, reviews)[0];
    return {
      week,
      weekNet: week.reduce((s, t) => s + t.pnl, 0),
      focus,
      habits: habits(trades, reviews),
      strengths: strengths(trades, reviews),
      now: traits(recent, reviews),
      why: traitReasons(recent, reviews),
      recentAll: recent === trades,
      before: traits(lastMonth, reviews),
    };
  }, [trades, reviews, now]);

  if (!data) return <div className="min-h-96" />;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-start gap-3">
        <span className="bg-brand grid size-10 shrink-0 place-items-center rounded-full">
          <ScanFace className="size-5 text-white" aria-hidden />
        </span>
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Mirror</h1>
          <p className="text-muted mt-0.5 max-w-2xl text-[13.5px] leading-relaxed">
            Trading is a reflection of you. The market doesn&apos;t beat most traders; their habits
            do. Here&apos;s what your own {real ? "broker " : ""}trades say about you, in plain
            words.
          </p>
        </div>
      </div>

      {trades.length < 5 ? (
        <div className="border-border bg-surface mt-6 rounded-xl border p-6 text-center">
          <p className="text-[15px] font-semibold">The mirror needs a few trades first</p>
          <p className="text-muted mx-auto mt-1 max-w-md text-[13px]">
            After 5 closed trades, Jaguar starts telling you what it sees. The more you trade and
            review, the clearer the picture.
          </p>
          <Link
            href={real ? "/real/import" : "/trade"}
            className="bg-brand mt-4 inline-flex h-9 items-center rounded-md px-4 text-[13px] font-semibold text-white"
          >
            {real ? "Import your history" : "Trade"}
          </Link>
        </div>
      ) : (
        <>
          {/* ---- This week ---- */}
          <section className="border-border bg-surface mt-6 grid gap-4 rounded-xl border p-5 md:grid-cols-[14rem_1fr]">
            <div>
              <p className="text-muted text-[12px]">Your last 7 days</p>
              <p className="mt-1 text-[22px] font-semibold tabular-nums">
                {data.week.length} trade{data.week.length === 1 ? "" : "s"}
              </p>
              {data.week.length > 0 && (
                <p
                  className={cn(
                    "text-[14px] font-semibold tabular-nums",
                    data.weekNet >= 0 ? "text-profit" : "text-loss",
                  )}
                >
                  {data.weekNet >= 0 ? "+" : ""}
                  {formatMoney(data.weekNet)}
                </p>
              )}
            </div>
            <div className="border-border md:border-l md:pl-5">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Lightbulb className="text-foreground size-4" aria-hidden /> This week, work on one
                thing
              </p>
              {data.focus ? (
                <>
                  <p className="mt-1.5 text-[15px] font-semibold">{data.focus.title}</p>
                  <p className="text-muted mt-0.5 text-[13px] leading-relaxed">
                    {data.focus.evidence}
                  </p>
                  <p className="bg-brand/10 mt-2 rounded-lg px-3 py-2 text-[13px] leading-relaxed">
                    <span className="font-semibold">Try this: </span>
                    {data.focus.tip}
                  </p>
                </>
              ) : (
                <p className="text-muted mt-1.5 text-[13px] leading-relaxed">
                  No costly habit shows in your trades right now. Keep doing what you&apos;re doing,
                  and keep reviewing your trades so the mirror stays honest.
                </p>
              )}
            </div>
          </section>

          <DisciplineChart trades={trades} reviews={reviews} />
          <AdjustmentsCard trades={trades} />
          <TiltCard trades={trades} now={now} />
          <PastSelfCard trades={trades} reviews={reviews} now={now} />
          <PartsVsFullCard trades={trades} now={now} />

          {/* ---- Who you are becoming ---- */}
          {data.now && (
            <section className="mt-8">
              <h2 className="text-[17px] font-semibold tracking-tight">Who you are as a trader</h2>
              <p className="text-muted mt-0.5 mb-3 max-w-3xl text-[12.5px] leading-relaxed">
                Four good habits, each scored out of 100 from{" "}
                {data.recentAll ? "all your trades" : "your last 30 days"}. 100 means you did it on
                every trade. Under each score: what pulled it down, and how to raise it.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {TRAITS.map((tr) => {
                  const v = data.now![tr.key];
                  const before = data.before?.[tr.key];
                  const change = before === undefined ? null : v - before;
                  return (
                    <div key={tr.key} className="border-border bg-surface rounded-xl border p-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[14px] font-semibold">{tr.name}</p>
                        <p className="text-[18px] font-semibold tabular-nums">
                          {v}
                          {change !== null && change !== 0 && (
                            <span className="text-muted ml-2 text-[12px] font-medium">
                              {change > 0 ? "+" : ""}
                              {change} since last month
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="bg-foreground/[0.06] mt-2 h-2 overflow-hidden rounded-full">
                        <div className="bg-brand h-full rounded-full" style={{ width: `${v}%` }} />
                      </div>
                      <p className="mt-2 text-[12.5px] font-medium">{tr.about}</p>
                      {data.why && (
                        <p className="text-muted mt-1 text-[12.5px] leading-relaxed">
                          {data.why[tr.key].why}
                        </p>
                      )}
                      {data.why?.[tr.key].raise && (
                        <p className="mt-2 text-[12.5px] leading-relaxed">
                          <span className="font-semibold">To raise it: </span>
                          {data.why[tr.key].raise}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <HabitCosts trades={trades} reviews={reviews} now={now} />
          <MirrorExtras trades={trades} reviews={reviews} now={now} />

          {/* ---- Habits ---- */}
          <section className="mt-8">
            <h2 className="text-[17px] font-semibold tracking-tight">Your habits</h2>
            <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
              From all your trades, the costliest first. Each one comes with one small thing to try.
            </p>
            {data.habits.length ? (
              <div className="space-y-3">
                {data.habits.map((h) => (
                  <article key={h.id} className="border-border bg-surface rounded-xl border p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-semibold">{h.title}</h3>
                      {h.cost > 0 && (
                        <span className="text-loss text-[13px] font-semibold tabular-nums">
                          Cost you about {formatMoney(h.cost)}
                        </span>
                      )}
                    </div>
                    <p className="text-muted mt-1 text-[13px] leading-relaxed">{h.evidence}</p>
                    <p className="mt-2 text-[13px] leading-relaxed">
                      <span className="font-semibold">Try this: </span>
                      {h.tip}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="border-border bg-surface text-muted rounded-xl border p-4 text-[13px]">
                No costly habits found yet. Review your trades in the Journal (feelings, plan
                followed) and the mirror sees more.
              </p>
            )}
          </section>

          {/* ---- Strengths ---- */}
          {data.strengths.length > 0 && (
            <section className="mt-8">
              <h2 className="text-[17px] font-semibold tracking-tight">What you do well</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {data.strengths.map((s) => (
                  <div
                    key={s.id}
                    className="border-border bg-surface flex gap-3 rounded-xl border p-4"
                  >
                    <Sparkles className="text-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                    <div>
                      <p className="text-[14px] font-semibold">{s.title}</p>
                      <p className="text-muted mt-0.5 text-[12.5px]">{s.evidence}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
