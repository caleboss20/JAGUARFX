"use client";
/**
 * The trades behind one bar of trade-bars.tsx, listed under the chart once the bar
 * is pressed (the founder, 19 Dec 2026: a student who sees "broke a rule" must be
 * able to see which rule, and the chart, and so must the mentor).
 *
 * Each row: when, market and side, the result, and every rule it broke in plain
 * words. The row opens the trade's own screen (trade-page.tsx): the mentor's for a
 * student's trade, the student's own for theirs. Rows without a screen to open
 * (the made-up example trades have no prices to draw) simply aren't links.
 */
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { BarTrade } from "../results/mentor-dashboard";
import { marketName } from "../rules/class-rules";
import { BREAK_TEXT, breakDetail, resultR } from "../rules/trade-rules";
import { Result } from "./trade-list";
import { TradeBars, type TradeBar } from "./trade-bars";
import { clockTime, shortDay } from "./words";

export function BarTrades({
  label,
  trades,
  showWho,
  hrefOf,
  onClose,
}: {
  /** "Wed": the bar these came from. */
  label: string;
  trades: BarTrade[];
  /** The mentor sees whose each trade is; a student only has their own. */
  showWho: boolean;
  /** The trade's own screen, or null when there is none to open. */
  hrefOf: (t: BarTrade) => string | null;
  onClose: () => void;
}) {
  // A broken rule first, since that is what someone came to see; then the latest.
  const latest = trades.toSorted(
    (a, b) =>
      Number(b.trade.breaks.length > 0) - Number(a.trade.breaks.length > 0) ||
      b.trade.closedAt - a.trade.closedAt,
  );
  return (
    <section aria-label={`Trades on ${label}`} className="mt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] font-semibold">
          {label}: {latest.length} {latest.length === 1 ? "trade" : "trades"}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2"
        >
          Close
        </button>
      </div>
      <ul className="mt-2 space-y-1.5">
        {latest.map((t) => (
          <li key={`${t.cls.id} ${t.trade.id}`}>
            <Row item={t} showWho={showWho} href={hrefOf(t)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({ item, showWho, href }: { item: BarTrade; showWho: boolean; href: string | null }) {
  const { trade, student, task } = item;
  const broke = trade.breaks.length > 0;
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium">
          {showWho && <bdi className="font-semibold">{student.name} · </bdi>}
          {trade.side === "buy" ? "Buy" : "Sell"} {marketName(trade.symbol)}
        </p>
        <p className="text-muted tabular text-[12px]">
          {shortDay(trade.closedAt)}, closed {clockTime(trade.closedAt)}
        </p>
        {/* Every rule it broke, in the words the mentor's rules use. */}
        <ul
          className={cn("mt-1 space-y-0.5 text-[12.5px]", broke ? "text-brand-ink" : "text-muted")}
        >
          {broke ? (
            trade.breaks.map((b) => (
              <li key={b}>
                {task ? breakDetail(b, task, marketName(task.symbol)) : BREAK_TEXT[b]}
              </li>
            ))
          ) : (
            <li>Kept every rule</li>
          )}
        </ul>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Result r={resultR(trade)} pct={trade.resultPct} />
        {href && (
          <span className="text-[12.5px] font-semibold underline underline-offset-2">
            Open the chart
          </span>
        )}
      </div>
    </>
  );
  const box = "bg-surface-raised flex items-start gap-3 rounded-xl px-4 py-3";
  return href ? (
    <Link href={href} className={cn(box, "hover:bg-foreground/10 transition-colors")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/**
 * The bars and, under them, the trades of the bar that was pressed: what every
 * trade chart in the classes uses, for the mentor and for the student.
 */
export function BarsWithTrades({
  bars,
  showWho,
  hrefOf,
}: {
  bars: (TradeBar & { trades: BarTrade[] })[];
  showWho: boolean;
  hrefOf: (t: BarTrade) => string | null;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const bar = bars.find((b) => b.key === picked);
  return (
    <>
      <TradeBars bars={bars} picked={bar?.key} onPick={setPicked} />
      {bar && (
        <BarTrades
          label={bar.label}
          trades={bar.trades}
          showWho={showWho}
          hrefOf={hrefOf}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
