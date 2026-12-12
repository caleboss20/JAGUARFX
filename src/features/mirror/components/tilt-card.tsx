"use client";
/**
 * Mirror: your tilt score for the last 7 days (tilt.ts). One bar per day,
 * taller = more on tilt, the week's score, one honest sentence and the
 * moments behind it. Bars use amber, not red: tilt isn't money.
 */
import { useMemo } from "react";
import { dayKey } from "@/features/journal/journal-stats";
import { cn } from "@/lib/utils";
import { MAX_TILT, TILT_FROM, tiltDays, tiltLine, weekTilt } from "../tilt";
import type { MirrorTrade } from "../mirror";

/** Moments listed under the bars, newest first. */
const SHOW_MOMENTS = 5;

const weekday = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });

export function TiltCard({ trades, now }: { trades: MirrorTrade[]; now: number }) {
  const days = useMemo(() => tiltDays(trades, now), [trades, now]);
  const week = weekTilt(days);
  const moments = days
    .flatMap((d) => d.moments)
    .sort((a, b) => b.at - a.at)
    .slice(0, SHOW_MOMENTS);
  if (!days.some((d) => d.trades > 0)) return null;

  return (
    <section className="border-border bg-surface mt-4 rounded-xl border p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-tight">Tilt, last 7 days</h2>
        <p className="text-[13px]">
          <span className="text-muted">This week </span>
          <span className="tabular text-[18px] font-semibold">{week}</span>
          <span className="text-muted"> / {MAX_TILT}</span>
        </p>
      </div>
      <p className="text-muted mt-0.5 max-w-3xl text-[12.5px] leading-relaxed">
        Tilt is trading on emotion after a loss: jumping straight back in, risking more to win it
        back, or carrying on after losing twice. 0 is calm; 100 is full tilt.
      </p>

      <div className="mt-4 grid grid-cols-7 items-end gap-2" aria-label="Tilt by day">
        {days.map((d) => (
          <div key={d.day} className="flex flex-col items-center gap-1">
            <div className="bg-foreground/[0.06] relative flex h-20 w-full items-end overflow-hidden rounded-md">
              <div
                className={cn(
                  "w-full rounded-md",
                  d.score >= TILT_FROM ? "bg-brand" : "bg-brand/50",
                )}
                style={{ height: `${(d.score / MAX_TILT) * 100}%` }}
              />
            </div>
            <span className="tabular text-[11.5px] font-medium">{d.trades ? d.score : "-"}</span>
            <span className="text-muted text-[11px]">{weekday(d.day)}</span>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[13.5px] leading-relaxed font-medium">{tiltLine(days)}</p>

      {moments.length > 0 && (
        <ul className="border-border/70 text-muted mt-3 space-y-1 border-t pt-3 text-[12.5px]">
          {moments.map((m) => (
            <li key={m.tradeId + m.sign}>
              <span className="text-foreground">{weekday(dayKey(m.at))}</span> {m.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
