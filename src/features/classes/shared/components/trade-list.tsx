"use client";
/**
 * A list of finished trades, each with its result, every rule it broke, what
 * Jaguar's own record says about it, and the student's answers. The mentor and
 * the student see the very same list, so they can talk about the same thing.
 *
 * It judges nothing: each trade arrives already checked against the rules of the
 * assignment it was made for (JudgedTrade in shared/results/performance.ts).
 */
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { JudgedTrade } from "../results/performance";
import { marketName } from "../rules/class-rules";
import { breakDetail, RECORD_TEXT, resultR } from "../rules/trade-rules";
import { Replies } from "./replies";
import { resultColour, rText, shortDay } from "./words";

/** Enough to see how it's going; the rest comes in steps, so hundreds of trades stay quick to open. */
const TRADES_SHOWN = 10;
const TRADES_MORE = 50;

/** Each trade with its result and any rule it broke, the latest first: the same for the mentor and the student. */
export function TradeList({
  trades,
  hrefOf,
}: {
  trades: JudgedTrade[];
  /** The page with the trade on its chart. */
  hrefOf?: (trade: JudgedTrade) => string;
}) {
  const [shown, setShown] = useState(TRADES_SHOWN);
  const latest = [...trades].sort((x, y) => y.trade.closedAt - x.trade.closedAt);
  return (
    <>
      <ul className="divide-border border-border mt-5 divide-y border-y">
        {latest.slice(0, shown).map(({ trade: t, task }) => (
          <li key={`${task.id} ${t.id}`} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium">
                {t.side === "buy" ? "Buy" : "Sell"} {marketName(t.symbol)}
              </p>
              <p className="text-muted tabular text-[12.5px]">
                {shortDay(t.closedAt)},{" "}
                {t.riskPct === null ? "risk unknown" : `${t.riskPct}% risked`}
              </p>
              {t.breaks.map((b) => (
                <p key={b} className="text-brand-ink tabular mt-0.5 text-[12.5px] font-medium">
                  {breakDetail(b, task, marketName(task.symbol))}
                </p>
              ))}
              {t.record && RECORD_TEXT[t.record] && (
                <p className="text-muted mt-0.5 text-[12.5px]">{RECORD_TEXT[t.record]}</p>
              )}
              <Replies questions={task.questions} replies={t.replies} />
            </div>
            <span className="flex shrink-0 flex-col items-end gap-1.5">
              <Result pct={t.resultPct} r={resultR(t)} />
              {hrefOf && (
                <Link
                  href={hrefOf({ trade: t, task })}
                  className="text-[12.5px] font-semibold underline underline-offset-2"
                >
                  See the chart
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
      {trades.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + TRADES_MORE)}
          className="mt-4 text-[13.5px] font-semibold underline underline-offset-2"
        >
          Show {Math.min(TRADES_MORE, trades.length - shown)} more of {trades.length}
        </button>
      )}
    </>
  );
}

/** In R when the risk is known, otherwise in % of the balance. */
export function Result({ r, pct }: { r: number | null; pct: number }) {
  // Coloured by the number shown: trades with different risks can add up to +0.1R and still lose %.
  const shown = r ?? pct;
  return (
    <span className={cn("tabular shrink-0 text-[14px] font-semibold", resultColour(shown))}>
      {r === null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : rText(r)}
    </span>
  );
}
