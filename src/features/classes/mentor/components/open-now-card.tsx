"use client";
/**
 * "Happening now": the trades students are in at this moment, and whether each
 * follows the mentor's rules (open-now.ts). On the dashboard it covers every
 * class; inside a class, that one.
 *
 * It is as fresh as the last look at the database (use-members.ts), and says so:
 * a mentor must never think a trade is still running when it has just closed.
 */
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { Face } from "../../shared/components/face";
import { FLAT_CARD } from "../../shared/components/figures";
import { sinceText } from "../../shared/components/words";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { openNow } from "../../shared/results/open-now";
import { marketName } from "../../shared/rules/class-rules";
import { breakDetail } from "../../shared/rules/trade-rules";

/** A class can have hundreds of students; the ones breaking a rule are at the top anyway. */
const SHOWN = 6;

export function OpenNowCard({
  groups,
  now,
  example = false,
}: {
  groups: ClassGroup[];
  now: number;
  example?: boolean;
}) {
  const [all, setAll] = useState(false);
  const trades = openNow(groups, now);
  const broken = trades.filter((t) => t.breaks.length > 0).length;
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[17px] font-semibold">Happening now</h2>
        <p className="text-muted tabular text-[13px]">
          {trades.length === 0
            ? "Checked every 30 seconds"
            : `${trades.length} open, ${broken === 0 ? "all" : trades.length - broken} following your rules`}
        </p>
      </div>
      {trades.length === 0 ? (
        <p className="text-muted mt-2 text-[13.5px] leading-relaxed">
          Nobody is in a trade. When a student opens one, it shows here with your rules already
          checked.
        </p>
      ) : (
        <ul className="divide-border mt-3 divide-y">
          {trades
            .slice(0, all ? undefined : SHOWN)
            .map(({ cls, student, trade: t, task, breaks }) => (
              <li key={`${student.id} ${t.id}`}>
                <Link
                  href={addressOf({
                    at: "trade",
                    classId: cls.id,
                    student: student.id,
                    trade: t.id,
                    example,
                  })}
                  className="hover:bg-foreground/5 -mx-3 flex items-center gap-3.5 rounded-xl px-3 py-3 transition-colors"
                >
                  <Face student={student} />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-[14px] font-semibold">
                      {student.name}
                    </span>
                    <span className="text-muted tabular block text-[12.5px]">
                      {t.side === "buy" ? "Buy" : "Sell"} {marketName(t.symbol)},{" "}
                      {t.riskPct === null ? "no stop loss" : `${t.riskPct}% at risk`}, opened{" "}
                      {sinceText(t.openedAt, now)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "max-w-[45%] text-right text-[12.5px] leading-snug font-medium",
                      breaks.length > 0 ? "text-brand-ink" : "text-foreground",
                    )}
                  >
                    {breaks.length === 0
                      ? "Follows your rules"
                      : breaks.map((b) => (
                          <span key={b} className="block">
                            {breakDetail(b, task, marketName(task.symbol))}
                          </span>
                        ))}
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      )}
      <p className="text-muted mt-3 text-[12.5px]">
        Students can choose to show a trade only once it has closed.
      </p>
      {trades.length > SHOWN && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-3 text-[13.5px] font-semibold underline underline-offset-2"
        >
          Show all {trades.length}
        </button>
      )}
    </section>
  );
}
