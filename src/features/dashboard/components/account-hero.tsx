"use client";

/**
 * The top of the dashboard: your money, big and clear, like a banking app.
 *
 *   Total balance                                  [Today 7D 30D 90D All]
 *   $10,089.23        (rolls up when the page opens)
 *   [+$86.59  +0.87%]  in the last 30 days
 *   All time: +$89.23 since you started with $10,000
 *                                    Equity | Open P&L | Today's P&L
 *
 * Green and red only for profit and loss; everything else stays neutral.
 */
import { LocalMoney, useLocalMoney } from "@/features/currency/use-local-money";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { HIDDEN_MONEY, useHideMoney } from "@/features/trade/hide-money";
import { useOpenPnl } from "@/features/trade/use-open-pnl";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "-" : "") + formatMoney(Math.abs(n));
const pnlClass = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** A dollar amount that rolls to its value: from 0 on first view, then from the last value. */
function Rolling({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  // What's on screen right now (null until the first animation frame).
  const onScreen = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = onScreen.current ?? 0;
    if (still || start === value) {
      // No roll: just show the value (it may have changed while the page loaded).
      raf = requestAnimationFrame(() => {
        onScreen.current = value;
        setShown(value);
      });
      return () => cancelAnimationFrame(raf);
    }
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1100);
      const v = p >= 1 ? value : start + (value - start) * easeOut(p);
      onScreen.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const text = formatMoney(shown);
  const dot = text.lastIndexOf(".");
  return (
    <span className={className} aria-label={formatMoney(value)}>
      <span aria-hidden>{dot > 0 ? text.slice(0, dot) : text}</span>
      {dot > 0 && (
        <span aria-hidden className="text-muted text-[0.55em] font-medium">
          {text.slice(dot)}
        </span>
      )}
    </span>
  );
}

export function AccountHero({
  balance,
  startingBalance,
  periodPnl,
  periodText,
  trades,
  todayPnl,
  picker,
  netDeposits = 0,
}: {
  balance: number;
  startingBalance: number;
  /** Closed-trade P&L in the chosen period. */
  periodPnl: number;
  /** "today", "in the last 30D"... */
  periodText: string;
  trades: number;
  /** Closed-trade P&L today. */
  todayPnl: number;
  /** The period buttons. */
  picker: React.ReactNode;
  /** Money deposited minus withdrawn since the start (imported history): not profit. */
  netDeposits?: number;
}) {
  const openPnl = useOpenPnl();
  const equity = balance + openPnl;
  const before = balance - periodPnl;
  const pct = before > 0 ? (periodPnl / before) * 100 : 0;
  const allTime = balance - startingBalance - netDeposits;
  const [hide, setHide] = useHideMoney();
  // Your own currency too (cedis, euros...), when you have one and money isn't hidden.
  const local = useLocalMoney();
  const inLocal = (n: number, withSign = true) =>
    local && !hide
      ? `≈ ${withSign && n > 0 ? "+" : withSign && n < 0 ? "−" : ""}${local(Math.abs(n))}`
      : undefined;
  const money = (text: string) => (hide ? HIDDEN_MONEY : text);

  return (
    <section className="border-border bg-surface rounded-2xl border p-6 md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <p className="text-muted text-sm font-medium">Total balance</p>
          <button
            type="button"
            onClick={() => setHide(!hide)}
            aria-pressed={hide}
            aria-label={hide ? "Show my money" : "Hide my money"}
            title={hide ? "Show my money" : "Hide my money"}
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 place-items-center rounded-md"
          >
            {hide ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {picker}
      </div>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="min-w-0">
          {hide ? (
            <span className="block text-5xl font-semibold tracking-tight md:text-6xl">
              {HIDDEN_MONEY}
            </span>
          ) : (
            <Rolling
              value={balance}
              className="block text-5xl font-semibold tracking-tight tabular-nums md:text-6xl"
            />
          )}
          {!hide && (
            <LocalMoney usd={balance} className="text-muted mt-1 block text-sm tabular-nums" />
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold tabular-nums",
                periodPnl > 0
                  ? "bg-profit/10 text-profit"
                  : periodPnl < 0
                    ? "bg-loss/10 text-loss"
                    : "bg-foreground/[0.06] text-muted",
              )}
            >
              {money(signed(periodPnl))}
              <span className="font-medium opacity-80">
                {pct > 0 ? "+" : ""}
                {pct.toFixed(2)}%
              </span>
            </span>
            {periodPnl !== 0 && inLocal(periodPnl) && (
              <span className={cn("font-medium tabular-nums", pnlClass(periodPnl))}>
                {inLocal(periodPnl)}
              </span>
            )}
            <span className="text-muted">
              {periodText} · {trades} closed trade{trades === 1 ? "" : "s"}
            </span>
          </div>
          <p className="text-muted mt-2 text-sm">
            All time:{" "}
            <span className={cn("font-medium tabular-nums", pnlClass(allTime))}>
              {money(signed(allTime))}
              {allTime !== 0 && inLocal(allTime) && ` (${inLocal(allTime)})`}
            </span>{" "}
            since you started with {money(formatMoney(startingBalance))}
            {netDeposits !== 0 && (
              <>
                {" "}
                ({netDeposits > 0 ? "plus" : "less"} {money(formatMoney(Math.abs(netDeposits)))}{" "}
                {netDeposits > 0 ? "deposited" : "withdrawn"} since)
              </>
            )}
          </p>
        </div>

        <dl className="border-border divide-border grid grid-cols-3 divide-x rounded-xl border">
          <Stat
            label="Equity"
            value={money(formatMoney(equity))}
            sub={inLocal(equity, false)}
            tip="Your balance plus the profit or loss of trades still open: what the account is worth right now."
          />
          <Stat
            label="Open P&L"
            value={money(signed(openPnl))}
            sub={openPnl ? inLocal(openPnl) : undefined}
            className={pnlClass(openPnl)}
            tip="Profit or loss of the trades you have open, at live prices. It becomes real when you close them."
          />
          <Stat
            label="Today"
            value={money(signed(todayPnl))}
            sub={todayPnl ? inLocal(todayPnl) : undefined}
            className={pnlClass(todayPnl)}
            tip="Profit or loss of the trades you closed today."
          />
        </dl>
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  className,
  tip,
  sub,
}: {
  label: string;
  value: string;
  className?: string;
  tip: string;
  /** The same amount in your own currency. */
  sub?: string;
}) {
  return (
    <div className="px-4 py-3 md:px-5">
      <dt className="text-muted flex items-center gap-1 text-xs whitespace-nowrap">
        {label}
        <InfoTip title={label}>{tip}</InfoTip>
      </dt>
      <dd
        className={cn(
          "mt-1 text-xl font-semibold tracking-tight whitespace-nowrap tabular-nums",
          className,
        )}
      >
        {value}
      </dd>
      {sub && (
        <dd className="text-muted mt-0.5 text-[11.5px] whitespace-nowrap tabular-nums">{sub}</dd>
      )}
    </div>
  );
}
