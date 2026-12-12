"use client";
/** Inside the "You lost on this setup before" check: both charts, and what happened last time. */
import { formatMoney } from "@/lib/format";
import { marketInfo } from "@/features/market/symbols";
import type { Bar } from "../hunt";
import { MiniCandles } from "./mini-candles";

export function LostSetupBody({
  now,
  before,
  score,
  trade,
  mistakes,
  feeling,
  wins,
  losses,
}: {
  now: Bar[];
  before: Bar[];
  score: number;
  trade: { symbol: string; side: "buy" | "sell"; pnl: number; openedAt: number };
  mistakes: string[];
  feeling?: string;
  /** Your trades from charts this alike, in this direction on this market. */
  wins: number;
  losses: number;
}) {
  const name = marketInfo(trade.symbol)?.displayName ?? trade.symbol;
  const when = new Date(trade.openedAt).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return (
    <>
      <span className="mb-3 grid grid-cols-2 gap-2">
        <span className="border-border block rounded-lg border p-2">
          <span className="text-muted block text-[11px]">Last time ({when})</span>
          <MiniCandles bars={before} className="mt-1 h-20 w-full" />
        </span>
        <span className="border-border block rounded-lg border p-2">
          <span className="text-muted block text-[11px]">Right now</span>
          <MiniCandles bars={now} className="mt-1 h-20 w-full" />
        </span>
      </span>
      The chart looks {score}% like it did before your {trade.side === "buy" ? "buy" : "sell"} on{" "}
      {name} on {when}, which lost <b className="text-loss">{formatMoney(Math.abs(trade.pnl))}</b>.
      {mistakes.length > 0 && <> You noted: {mistakes.join(", ").toLowerCase()}.</>}
      {feeling && <> You felt {feeling.toLowerCase()} going in.</>}{" "}
      <b>
        From charts like this, your {trade.side === "buy" ? "buys" : "sells"} on {name}: {losses}{" "}
        lost, {wins} won.
      </b>{" "}
      Is this your plan, or the wish to win it back? If it&apos;s the same trade for the same
      reason, expect the same result.
    </>
  );
}
