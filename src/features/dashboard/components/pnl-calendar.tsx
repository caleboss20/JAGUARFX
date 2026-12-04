"use client";

/**
 * A compact month of daily results: each day tinted green or red, deeper for
 * bigger days. Click a day to open it in the journal.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { byDay, dayKey, heatLevel, monthGrid } from "@/features/journal/journal-stats";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const HEAT_PCT = [0, 16, 34, 62, 92];

function tint(total: number, level: number): string | undefined {
  if (level === 0) return undefined;
  const color = total > 0 ? "var(--color-profit)" : "var(--color-loss)";
  return `color-mix(in oklab, ${color} ${HEAT_PCT[level]}%, transparent)`;
}

const short = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a.toFixed(0);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${s}`;
};

export function PnlCalendar({
  trades,
  startingBalance,
  now,
}: {
  trades: ClosedTrade[];
  startingBalance: number;
  now: number;
}) {
  const [offset, setOffset] = useState(0);
  const base = new Date(now || 0);
  const year = new Date(base.getFullYear(), base.getMonth() + offset, 1).getFullYear();
  const month = new Date(base.getFullYear(), base.getMonth() + offset, 1).getMonth();
  const today = now ? dayKey(now) : "";

  const { grid, days, maxAbs, total, green, red } = useMemo(() => {
    const days = byDay(trades, "$", startingBalance);
    const inMonth = [...days.entries()].filter(([k]) => {
      const [y, m] = k.split("-").map(Number);
      return y === year && m - 1 === month;
    });
    return {
      grid: monthGrid(year, month),
      days,
      maxAbs: Math.max(0, ...inMonth.map(([, d]) => Math.abs(d.total))),
      total: inMonth.reduce((s, [, d]) => s + d.total, 0),
      green: inMonth.filter(([, d]) => d.total > 0).length,
      red: inMonth.filter(([, d]) => d.total < 0).length,
    };
  }, [trades, startingBalance, year, month]);

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">
          {new Date(year, month).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOffset(offset - 1)}
            className="hover:bg-foreground/[0.05] grid size-7 place-items-center rounded-md"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setOffset(offset + 1)}
            disabled={offset >= 0}
            className="hover:bg-foreground/[0.05] grid size-7 place-items-center rounded-md disabled:opacity-30"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <p className="text-muted mt-1 text-sm">
        <span
          className={cn(
            "money font-medium tabular-nums",
            total > 0 ? "text-profit" : total < 0 && "text-loss",
          )}
        >
          {total > 0 ? "+" : ""}
          {formatMoney(total)}
        </span>{" "}
        · {green} green day{green === 1 ? "" : "s"}, {red} red
      </p>

      <div className="text-muted mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-medium">
        {WEEKDAYS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {grid.map((date) => {
          const key = dayKey(date.getTime());
          const outside = date.getMonth() !== month;
          const d = outside ? undefined : days.get(key);
          const level = d ? heatLevel(d.total, maxAbs) : 0;
          const deep = level >= 3;
          const cell = (
            <>
              <span
                className={cn(
                  "text-[10px]",
                  key === today
                    ? "bg-brand grid size-4 place-items-center rounded-full font-semibold text-white"
                    : deep
                      ? "text-white/80"
                      : "text-muted",
                )}
              >
                {date.getDate()}
              </span>
              {d && (
                <span
                  className={cn(
                    "money mt-auto text-[10px] font-semibold tabular-nums",
                    deep
                      ? "text-white"
                      : d.total > 0
                        ? "text-profit"
                        : d.total < 0
                          ? "text-loss"
                          : "",
                  )}
                >
                  {short(d.total)}
                </span>
              )}
            </>
          );
          const cls = cn(
            "flex h-11 flex-col rounded-md p-1",
            outside && "opacity-0",
            !d && "bg-foreground/[0.025]",
          );
          return d ? (
            <Link
              key={key}
              href={`/journal?day=${key}`}
              style={{ background: tint(d.total, level) }}
              className={cn(cls, "hover:ring-foreground/20 hover:ring-1")}
              aria-label={`${date.toDateString()}: ${d.trades} trade${d.trades === 1 ? "" : "s"}, ${formatMoney(d.total)}`}
            >
              {cell}
            </Link>
          ) : (
            <div key={key} className={cls} aria-hidden={outside}>
              {cell}
            </div>
          );
        })}
      </div>
    </section>
  );
}
