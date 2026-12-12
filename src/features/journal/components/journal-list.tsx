"use client";
/**
 * The journal list (/journal): every closed trade in the current paper
 * account, newest first (last in, first out: newestFirst). Each one is journaled automatically when it closes;
 * the "Review" column shows which ones still need your answers.
 */
import { useScope } from "@/features/real/scope";
import { ArrowDown, ArrowUp, NotebookPen } from "lucide-react";
import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { EMPTY_REVIEW, reviewProgress, useReviews } from "../journal-store";
import { formatDuration, resultR } from "../trade-story";
import { dayKey, newestFirst } from "../journal-stats";

/** `day` ("2026-12-01") shows only the trades that closed that day. */
export function JournalList({ day = null }: { day?: string | null }) {
  const journalBase = useScope().journal;
  const { closed: all } = usePaperAccount();
  const closed = newestFirst(day ? all.filter((t) => dayKey(t.closedAt) === day) : all);
  const reviews = useReviews();
  const toReview = closed.filter((t) => {
    const { done, total } = reviewProgress(reviews[t.id] ?? EMPTY_REVIEW);
    return done < total;
  }).length;

  if (all.length === 0) {
    return (
      <div className="border-border mt-6 rounded-xl border border-dashed px-6 py-16 text-center">
        <NotebookPen className="text-muted mx-auto size-8" />
        <p className="mt-3 font-medium">No trades yet</p>
        <p className="text-muted mx-auto mt-1 max-w-sm text-sm">
          Every trade you close is saved here automatically, with its chart, ready for you to
          review.
        </p>
        <Link
          href="/trade"
          className="bg-brand text-brand-foreground mt-5 inline-flex h-9 items-center rounded-md px-4 text-sm font-semibold"
        >
          Go to Trade
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6">
      {toReview > 0 && !day && (
        <p className="bg-brand/10 text-brand-ink mb-3 rounded-lg px-3 py-2 text-[13px]">
          {toReview} trade{toReview > 1 ? "s" : ""} waiting for your review. A few honest answers
          after each trade is how you find what to fix.
        </p>
      )}
      <div className="border-border bg-surface overflow-hidden rounded-xl border">
        <table className="w-full text-[13px]">
          <thead className="text-muted border-border border-b text-left text-[11px]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Date</th>
              <th className="px-4 py-2.5 font-medium">Market</th>
              <th className="px-4 py-2.5 font-medium">Side</th>
              <th className="px-4 py-2.5 text-right font-medium">Result</th>
              <th className="px-4 py-2.5 text-right font-medium">R</th>
              <th className="px-4 py-2.5 font-medium">Held</th>
              <th className="px-4 py-2.5 font-medium">Review</th>
            </tr>
          </thead>
          <tbody>
            {closed.map((t) => {
              const r = resultR(t);
              const { done, total } = reviewProgress(reviews[t.id] ?? EMPTY_REVIEW);
              const href = `${journalBase}/${t.id}`;
              return (
                <tr
                  key={t.id}
                  className="border-border hover:bg-foreground/[0.03] border-b last:border-0"
                >
                  <td className="px-4 py-2.5">
                    <Link href={href} className="hover:underline">
                      {new Date(t.closedAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={href} className="flex items-center gap-2 font-medium">
                      <CoinBadge symbol={t.symbol} className="size-5 text-[8px]" />
                      {marketInfo(t.symbol)?.displayName ?? t.symbol}
                    </Link>
                  </td>
                  <td
                    className={cn(
                      "px-4 py-2.5 font-medium",
                      t.side === "buy" ? "text-profit" : "text-loss",
                    )}
                  >
                    <span className="flex items-center gap-1">
                      {t.side === "buy" ? (
                        <ArrowUp className="size-3.5" />
                      ) : (
                        <ArrowDown className="size-3.5" />
                      )}
                      {t.side === "buy" ? "Buy" : "Sell"}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "tabular px-4 py-2.5 text-right font-semibold",
                      t.pnl >= 0 ? "text-profit" : "text-loss",
                    )}
                  >
                    {t.pnl >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(t.pnl))}
                  </td>
                  <td className="tabular text-muted px-4 py-2.5 text-right">
                    {r >= 0 ? "+" : ""}
                    {r.toFixed(2)}R
                  </td>
                  <td className="text-muted px-4 py-2.5">
                    {formatDuration(t.closedAt - t.openedAt)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={href}
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        done === total
                          ? "bg-profit/10 text-profit"
                          : "bg-brand/15 text-brand-ink hover:bg-brand/25",
                      )}
                    >
                      {done === total ? "Reviewed" : done ? `${done}/${total} answered` : "Review"}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
