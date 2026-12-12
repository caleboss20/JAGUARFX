"use client";
/**
 * Mirror: you against your past self (past-self.ts). Your last 30 days next
 * to the 30 before, rules first, and why other traders aren't the measure.
 * "Better" and "worse" are words, not colours; green and red stay for money.
 */
import { useMemo } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { pastSelf, pastSelfLine, PERIOD_DAYS, type Metric } from "../past-self";
import type { MirrorReview, MirrorTrade } from "../mirror";

function show(m: Metric, v: number): string {
  if (m.id === "net") return `${v >= 0 ? "+" : "-"}${formatMoney(Math.abs(v))}`;
  if (m.id === "avgR") return `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
  return `${Math.round(v * 100)}%`;
}

const CHANGE_WORDS: Record<Metric["change"], string> = {
  better: "better",
  worse: "worse",
  same: "about the same",
};

export function PastSelfCard({
  trades,
  reviews,
  now,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
  now: number;
}) {
  const r = useMemo(() => pastSelf(trades, reviews, now), [trades, reviews, now]);

  return (
    <section className="border-border bg-surface mt-4 rounded-xl border p-5">
      <h2 className="text-[17px] font-semibold tracking-tight">You against your past self</h2>
      <p className="text-muted mt-0.5 max-w-3xl text-[12.5px] leading-relaxed">
        Comparison is the thief of joy. Other traders post their best days, not their habits or
        their losses. The only fair comparison is you, a month ago.
      </p>
      {r ? (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-muted text-left text-[12px]">
                  <th className="pb-2 font-normal" />
                  <th className="pb-2 text-right font-normal">
                    The {PERIOD_DAYS} days before ({r.then.trades} trades)
                  </th>
                  <th className="pb-2 text-right font-normal">
                    Last {PERIOD_DAYS} days ({r.now.trades} trades)
                  </th>
                  <th className="pb-2 text-right font-normal" />
                </tr>
              </thead>
              <tbody className="divide-border/70 divide-y">
                {r.metrics.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 font-medium">{m.label}</td>
                    <td className="tabular text-muted py-2 text-right">{show(m, m.then)}</td>
                    <td className="tabular py-2 text-right font-semibold">{show(m, m.now)}</td>
                    <td
                      className={cn(
                        "py-2 pl-3 text-right text-[12px]",
                        m.change === "better" ? "text-foreground font-medium" : "text-muted",
                      )}
                    >
                      {CHANGE_WORDS[m.change]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[13.5px] leading-relaxed font-medium">
            {pastSelfLine(r.metrics)}
          </p>
        </>
      ) : (
        <p className="text-muted mt-3 text-[13px]">
          Once you have a few trades in each of the last two months, they show here side by side.
        </p>
      )}
    </section>
  );
}
