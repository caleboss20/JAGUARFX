"use client";
/**
 * Dashboard: "Your time in Jaguar". Hours in the app and on the charts today,
 * this week, this month, this year and all time, with the last 7 days as
 * small bars (the chart part darker). Counted by time-tracker.tsx.
 */
import { useSyncExternalStore } from "react";
import { useNow } from "@/features/plan/use-now";
import { cn } from "@/lib/utils";
import {
  formatDuration,
  readTimeSpent,
  summarize,
  TIME_SPENT_KEY,
  type TimeTotals,
} from "../time-spent";

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

/** The saved text (stable between renders), refreshed by the storage event and a slow poll. */
function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  window.addEventListener("storage", onChange);
  return () => {
    window.clearInterval(id);
    window.removeEventListener("storage", onChange);
  };
}
const read = () => {
  try {
    return localStorage.getItem(TIME_SPENT_KEY);
  } catch {
    return null;
  }
};

export function TimeSpentCard() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const now = useNow();
  if (!now) return null;
  const t = summarize(readTimeSpent(raw), now);
  const most = Math.max(60, ...t.last7.map((d) => d.app));
  const periods: { label: string; v: TimeTotals }[] = [
    { label: "Today", v: t.today },
    { label: "This week", v: t.week },
    { label: "This month", v: t.month },
    { label: "This year", v: t.year },
    { label: "All time", v: t.all },
  ];
  return (
    <section className="border-border bg-surface rounded-xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Your time in Jaguar</h2>
        {t.since && (
          <span className="text-muted text-[11.5px]">
            Since{" "}
            {new Date(`${t.since}T12:00:00`).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </div>
      <p className="text-muted mt-0.5 text-[12px]">
        Only time you were really here: the tab open and you active. Chart time is the Trade and
        Backtesting pages.
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-5">
        {periods.map(({ label, v }) => (
          <div key={label}>
            <dt className="text-muted text-[11.5px]">{label}</dt>
            <dd className="tabular mt-0.5 text-[17px] font-semibold">{formatDuration(v.app)}</dd>
            <dd className="text-muted tabular text-[11px]">
              {formatDuration(v.chart)} on charts
              {label !== "Today" && v.days > 0 && ` · ${v.days} day${v.days === 1 ? "" : "s"}`}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 flex h-20 items-end gap-2" aria-label="The last 7 days">
        {t.last7.map((d, i) => (
          <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="bg-foreground/[0.06] relative w-full overflow-hidden rounded-md"
              style={{ height: `${Math.max(4, (d.app / most) * 64)}px` }}
              title={`${formatDuration(d.app)} in Jaguar, ${formatDuration(d.chart)} on charts`}
            >
              <div
                className="bg-brand absolute inset-x-0 bottom-0"
                style={{ height: d.app ? `${(d.chart / d.app) * 100}%` : 0 }}
              />
            </div>
            <span className={cn("text-[10px]", i === 6 ? "font-semibold" : "text-muted")}>
              {DAY_LETTER[new Date(`${d.key}T12:00:00`).getDay()]}
            </span>
          </div>
        ))}
      </div>
      <p className="text-muted mt-2 flex items-center gap-3 text-[11px]">
        <span className="flex items-center gap-1">
          <span className="bg-brand size-2 rounded-sm" /> On charts
        </span>
        <span className="flex items-center gap-1">
          <span className="bg-foreground/[0.12] size-2 rounded-sm" /> Rest of Jaguar
        </span>
      </p>
    </section>
  );
}
