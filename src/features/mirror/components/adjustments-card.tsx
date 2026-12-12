"use client";
/**
 * Mirror: the gap between the trade you planned and the one you took, and how
 * you change trades once they're open, each with the feeling usually behind
 * it (adjustments.ts). Plain list, no icons; green and red only for money.
 */
import { useMemo } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adjustments, executionGap, gapLine } from "../adjustments";
import type { MirrorTrade } from "../mirror";

export function AdjustmentsCard({ trades }: { trades: MirrorTrade[] }) {
  const rows = useMemo(() => adjustments(trades), [trades]);
  const gap = useMemo(() => executionGap(trades), [trades]);
  if (!rows.length && !gap) return null;

  return (
    <section className="border-border bg-surface mt-4 rounded-xl border p-5">
      <h2 className="text-[17px] font-semibold tracking-tight">Plan against action</h2>
      <p className="text-muted mt-0.5 max-w-3xl text-[12.5px] leading-relaxed">
        Many traders know what to do and don&apos;t do it. This is the gap between the trade you
        planned and the one you took, and what you change once a trade is open.
      </p>

      {gap && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="text-muted">
              Kept of your plan, on {gap.trades} winners with a target
            </span>
            <span className="tabular font-semibold">{Math.round(gap.share * 100)}%</span>
          </div>
          <div className="bg-foreground/[0.06] mt-1.5 h-2 overflow-hidden rounded-full">
            <div
              className="bg-brand h-full rounded-full"
              style={{ width: `${Math.min(100, gap.share * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed font-medium">{gapLine(gap)}</p>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="border-border/70 mt-4 divide-y border-t">
          {rows.map((r) => (
            <li key={r.kind} className="divide-border/70 py-2.5">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="font-medium">
                  {r.label}{" "}
                  <span className="text-muted font-normal">
                    ({r.trades} trade{r.trades === 1 ? "" : "s"}, {r.avgR >= 0 ? "+" : ""}
                    {r.avgR.toFixed(1)}R on average)
                  </span>
                </span>
                <span
                  className={cn("tabular font-medium", r.net >= 0 ? "text-profit" : "text-loss")}
                >
                  {r.net >= 0 ? "+" : "-"}
                  {formatMoney(Math.abs(r.net))}
                </span>
              </div>
              <p className="text-muted mt-0.5 text-[12.5px]">{r.feeling}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
