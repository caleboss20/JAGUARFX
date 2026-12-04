"use client";

/**
 * Open trades, live: P&L in dollars and R, and where price sits between your
 * stop and your target (the line under each trade). Click a trade to open it
 * on the Trade screen.
 */
import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { formatDuration, riskUsd } from "@/features/journal/trade-story";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { useLiveTick } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { useOpenPnl } from "@/features/trade/use-open-pnl";
import { markPnl, type Position } from "@/features/trade/paper-engine";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";

const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const pnlClass = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");
const clamp = (n: number) => Math.min(100, Math.max(0, n));

export function OpenPositions({ positions, now }: { positions: Position[]; now: number }) {
  const total = useOpenPnl();
  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          Open trades
          {positions.length > 0 && (
            <span className="bg-foreground/[0.06] text-muted rounded-full px-2 py-0.5 text-xs font-medium tabular-nums">
              {positions.length}
            </span>
          )}
        </h2>
        {positions.length > 0 ? (
          <span className={cn("money text-sm font-semibold tabular-nums", pnlClass(total))}>
            {signed(total)}
          </span>
        ) : (
          <Link
            href="/trade"
            className="text-brand-ink flex items-center gap-1 text-sm font-medium"
          >
            Trade <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
      {positions.length === 0 ? (
        <div className="text-muted flex flex-1 items-center gap-3 py-6 text-sm">
          <Inbox className="size-5 shrink-0" aria-hidden />
          <p>No open trades. When you open one, its live profit or loss shows here.</p>
        </div>
      ) : (
        <ul className="-mx-2 mt-3 space-y-1">
          {positions.map((p) => (
            <PositionItem key={p.id} p={p} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PositionItem({ p, now }: { p: Position; now: number }) {
  const tick = useLiveTick(p.symbol);
  const pnl = tick ? markPnl(p, tick.price) : undefined;
  const risk = riskUsd({ ...p, exit: p.entry, pnl: 0, closedAt: p.openedAt, reason: "manual" });
  const r = pnl !== undefined && risk > 0 ? pnl / risk : undefined;
  // Where price is on the road from stop (0%) to target (100%).
  const end = p.takeProfit;
  const at = (price: number) =>
    end === undefined ? 0 : clamp(((price - p.stopLoss) / (end - p.stopLoss)) * 100);
  const name = marketInfo(p.symbol)?.displayName ?? p.symbol;

  return (
    <li>
      <Link
        href={`/trade?symbol=${encodeURIComponent(p.symbol)}`}
        className="hover:bg-foreground/[0.04] block rounded-lg px-2 py-2.5 transition-colors"
      >
        <span className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <CoinBadge symbol={p.symbol} className="size-5 text-[7px]" />
            <span className="truncate">
              <span className="font-medium">{name}</span>{" "}
              <span className="text-muted">
                {p.side === "buy" ? "Buy" : "Sell"} ·{" "}
                {now ? formatDuration(Math.max(0, now - p.openedAt)) : ""}
              </span>
            </span>
          </span>
          <span className={cn("money shrink-0 tabular-nums", pnl !== undefined && pnlClass(pnl))}>
            {pnl === undefined ? "Waiting for price" : signed(pnl)}
            {r !== undefined && (
              <span className="text-muted ml-1.5 text-xs">
                {r >= 0 ? "+" : ""}
                {r.toFixed(2)}R
              </span>
            )}
          </span>
        </span>
        {end !== undefined ? (
          <span className="mt-1.5 block">
            {/* Entry: above the bar, exactly over its mark (near an end, it lines up with that end). */}
            <span className="text-muted relative mb-1 block h-4 text-[11px] whitespace-nowrap tabular-nums">
              <span
                className={cn(
                  "absolute top-0",
                  at(p.entry) < 15
                    ? ""
                    : at(p.entry) > 85
                      ? "-translate-x-full"
                      : "-translate-x-1/2",
                )}
                style={{ left: `${at(p.entry)}%` }}
              >
                Entry {formatQuote(p.entry)}
              </span>
            </span>
            <span className="bg-foreground/[0.08] relative block h-1.5 rounded-full">
              {/* entry */}
              <span
                className="bg-foreground/40 absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ left: `${at(p.entry)}%` }}
              />
              {tick && (
                <span
                  className="bg-brand border-surface absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-[left] duration-500"
                  style={{ left: `${at(tick.price)}%` }}
                />
              )}
            </span>
            <span className="text-muted mt-1 flex h-4 justify-between text-[11px] whitespace-nowrap tabular-nums">
              <span>Stop {formatQuote(p.stopLoss)}</span>
              <span>Target {formatQuote(end)}</span>
            </span>
          </span>
        ) : (
          <span className="text-muted mt-1 block text-[11px] tabular-nums">
            Entry {formatQuote(p.entry)} · Stop {formatQuote(p.stopLoss)} · No target set
          </span>
        )}
      </Link>
    </li>
  );
}
