"use client";

/**
 * "Your patterns": plain-English findings from your journal. Click one to
 * see the trades behind it.
 */
import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import { marketInfo } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MIN_GROUP, type Finding } from "../insights";

export function PatternsCard({ findings, trades }: { findings: Finding[]; trades: ClosedTrade[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const byId = new Map(trades.map((t) => [t.id, t]));

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <h2 className="flex items-center gap-1.5 font-semibold">
        Your patterns
        <InfoTip title="Your patterns">
          Found in your journal answers for this period: how you felt, your reasons for entering,
          your mistakes, the session and whether you followed your plan. A pattern shows once at
          least {MIN_GROUP} trades back it up. The more trades you review, the more it finds.
        </InfoTip>
      </h2>
      {findings.length === 0 ? (
        <div className="mt-4 flex items-start gap-2.5 text-sm">
          <Lightbulb className="text-brand-ink mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-muted">
            No patterns yet. Review your trades in the journal (how you felt, why you entered, any
            mistakes) and Jaguar will show what works for you and what costs you.
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {findings.map((f) => {
            const isOpen = open === f.id;
            const Icon = f.tone === "warn" ? TrendingDown : TrendingUp;
            return (
              <li key={f.id} className="border-border rounded-xl border">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : f.id)}
                  className="hover:bg-foreground/[0.03] flex w-full items-start gap-3 rounded-xl p-3 text-left text-sm transition-colors"
                >
                  <span className="bg-brand/[0.12] mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg">
                    <Icon className="text-brand-ink size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{f.title}</span>
                    <span className="text-muted mt-0.5 block leading-snug">{f.text}</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "text-muted mt-1 size-4 shrink-0 transition-transform",
                      isOpen && "rotate-180",
                    )}
                    aria-hidden
                  />
                </button>
                {isOpen && (
                  <ul className="border-border mx-3 mb-3 border-t pt-2">
                    {f.tradeIds.slice(0, 5).map((id) => {
                      const t = byId.get(id);
                      if (!t) return null;
                      return (
                        <li key={id}>
                          <Link
                            href={`/journal/${id}`}
                            className="hover:bg-foreground/[0.04] -mx-1 flex justify-between gap-3 rounded-md px-1 py-1.5 text-[13px]"
                          >
                            <span>
                              {marketInfo(t.symbol)?.displayName ?? t.symbol}{" "}
                              <span className="text-muted">
                                {new Date(t.closedAt).toLocaleDateString(undefined, {
                                  day: "numeric",
                                  month: "short",
                                })}
                              </span>
                            </span>
                            <span
                              className={cn(
                                "tabular-nums",
                                t.pnl > 0 ? "text-profit" : t.pnl < 0 ? "text-loss" : "",
                              )}
                            >
                              <span className="money">
                                {t.pnl > 0 ? "+" : ""}
                                {formatMoney(t.pnl)}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                    {f.tradeIds.length > 5 && (
                      <li className="text-muted pt-1 text-xs">and {f.tradeIds.length - 5} more</li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
