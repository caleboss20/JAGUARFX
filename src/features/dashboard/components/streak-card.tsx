"use client";
/**
 * "Your streak": days in a row you traded or practised. Miss a day and it
 * starts again, which keeps the habit going. A backtest trade counts too, so
 * a weekend (or a day you don't want real-looking risk) can still keep it.
 */
import { Check, Flame, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { useNow } from "@/features/plan/use-now";
import type { PaperState } from "@/features/trade/paper-engine";
import { cn } from "@/lib/utils";
import { computeStreak, readPracticeDays, readStreakSince } from "../streak";

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export function StreakCard({
  account,
  discipline,
}: {
  account: PaperState;
  /** Trades in a row that kept every rule (see readiness.ts). */
  discipline?: { current: number; best: number };
}) {
  const now = useNow();
  const streak = useMemo(() => {
    if (!now) return null;
    const since = readStreakSince();
    const times = [
      ...account.positions.map((p) => p.openedAt),
      ...account.closed.map((t) => t.openedAt),
      ...readPracticeDays(),
    ].filter((t) => t >= since);
    return computeStreak(times, now);
  }, [account, now]);

  const current = streak?.current ?? 0;
  const done = streak?.doneToday ?? false;
  const message = !streak
    ? ""
    : done
      ? `Done for today. Come back tomorrow to make it ${current + 1}.`
      : current > 0
        ? `Trade or practise today to keep your ${current}-day streak. It resets at midnight.`
        : "Place a trade, or a trade in a backtest, to start your streak today.";

  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <div className="flex items-center gap-1.5">
        <h2 className="font-semibold">Your streak</h2>
        <InfoTip title="Your streak">
          Every day you place a trade (or a trade in a backtest) adds one. Miss a whole day and it
          starts again from zero. A little practice every day beats a big week once a month.
        </InfoTip>
      </div>
      <div className="mt-4 flex items-center gap-3.5">
        <span
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-full",
            done ? "bg-brand" : "bg-foreground/[0.08]",
          )}
        >
          <Flame className={cn("size-6", done ? "text-white" : "text-muted")} aria-hidden />
        </span>
        <div>
          <p className="text-2xl leading-none font-semibold tabular-nums">
            {current} day{current === 1 ? "" : "s"}
          </p>
          <p className="text-muted mt-1 text-xs">
            {streak && streak.best > current ? `Best: ${streak.best} days` : "in a row"}
          </p>
        </div>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label="The last 7 days">
        {(streak?.week ?? []).map((d) => {
          const letter = DAY_LETTER[new Date(`${d.key}T12:00:00`).getDay()];
          return (
            <li key={d.key} className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full",
                  d.active ? "bg-brand" : "bg-foreground/[0.06]",
                  d.today && !d.active && "border-brand border border-dashed",
                )}
                aria-label={`${d.today ? "Today" : d.key}: ${d.active ? "done" : "not done"}`}
              >
                {d.active && <Check className="size-3.5 text-white" strokeWidth={3} />}
              </span>
              <span className={cn("text-[10.5px]", d.today ? "font-semibold" : "text-muted")}>
                {letter}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-muted mt-4 text-[13px] leading-snug">{message}</p>
      {discipline && account.closed.length > 0 && (
        <div className="border-border mt-3 flex items-center justify-between gap-3 border-t pt-3">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="text-muted size-4" aria-hidden />
            <span className="text-[13px] font-medium">Rules kept</span>
            <InfoTip title="Rules kept">
              Trades in a row where you kept every rule of your plan and never moved a stop
              further away. Win or lose doesn&apos;t matter: this is the streak that makes
              traders.
            </InfoTip>
          </div>
          <span className="text-[13px] tabular-nums">
            <b>{discipline.current}</b> trade{discipline.current === 1 ? "" : "s"} in a row
            {discipline.best > discipline.current && (
              <span className="text-muted"> (best {discipline.best})</span>
            )}
          </span>
        </div>
      )}
      {streak && !done && (
        <div className="mt-auto flex gap-2 pt-4">
          <Link
            href="/trade"
            className="bg-brand flex h-8 flex-1 items-center justify-center rounded-md text-xs font-semibold text-white hover:opacity-90"
          >
            Trade
          </Link>
          <Link
            href="/backtest"
            className="border-border hover:bg-foreground/5 flex h-8 flex-1 items-center justify-center rounded-md border text-xs font-medium"
          >
            Practise in a backtest
          </Link>
        </div>
      )}
    </section>
  );
}
