"use client";

/**
 * Backtesting home: start a new backtest (market, timeframe, start date,
 * practice balance, risk) or carry on with a saved one.
 */
import { FlaskConical, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNow } from "@/features/plan/use-now";
import { confirmAction } from "@/features/trade/components/confirm-dialog";
import { MARKETS, marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { statsOf } from "../backtest-engine";
import { deleteSession, newId, saveSession, useSessions, type Session } from "../backtest-store";
import { BacktestSession } from "./backtest-session";

const TIMEFRAMES = ["5m", "15m", "30m", "1h", "4h", "1d"];
const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function BacktestView() {
  const sessions = useSessions();
  const [active, setActive] = useState<string | null>(null);
  const current = sessions.find((s) => s.id === active);

  if (current)
    return <BacktestSession key={current.id} initial={current} onExit={() => setActive(null)} />;

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      <NewBacktest onStart={(s) => (saveSession(s), setActive(s.id))} />
      <section className="border-border bg-surface rounded-2xl border p-5">
        <h2 className="font-semibold">Your backtests</h2>
        {sessions.length === 0 ? (
          <div className="text-muted mt-4 flex items-start gap-3 text-sm">
            <FlaskConical className="text-brand-ink mt-0.5 size-5 shrink-0" aria-hidden />
            <p className="leading-relaxed">
              A backtest replays a past chart candle by candle, so you can practise a strategy on
              months of history in an afternoon. You only see what a trader saw at the time, take
              practice trades with a stop, and Jaguar keeps score. It&apos;s separate from your
              paper account.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessions.map((s) => {
              const st = statsOf(s.trades, s.balance);
              return (
                <li
                  key={s.id}
                  className="border-border flex flex-wrap items-center gap-3 rounded-xl border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.name}</p>
                    <p className="text-muted text-xs">
                      {marketInfo(s.symbol)?.displayName ?? s.symbol} ·{" "}
                      {TRADE_INTERVALS.find((i) => i.value === s.interval)?.label} · from{" "}
                      {new Date(s.startAt).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p
                      className={cn(
                        "font-semibold tabular-nums",
                        st.netPnl > 0 ? "text-profit" : st.netPnl < 0 && "text-loss",
                      )}
                    >
                      {st.netPnl > 0 ? "+" : ""}
                      {formatMoney(st.netPnl)}
                    </p>
                    <p className="text-muted text-xs">
                      {st.trades} trade{st.trades === 1 ? "" : "s"}
                      {st.winRate !== undefined && ` · ${Math.round(st.winRate)}% won`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActive(s.id)}
                    className="bg-brand flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-white"
                  >
                    <Play className="size-3.5" /> Continue
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${s.name}`}
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: `Delete "${s.name}"?`,
                        body: <>Its {s.trades.length} practice trades are removed too.</>,
                        confirmLabel: "Delete",
                        tone: "loss",
                      });
                      if (ok) deleteSession(s.id);
                    }}
                    className="text-muted hover:text-loss grid size-8 place-items-center rounded-lg"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function NewBacktest({ onStart }: { onStart: (s: Session) => void }) {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("1h");
  // The default start: three months back (read on the client when the form is used).
  const [date, setDate] = useState("");
  const [balance, setBalance] = useState(10_000);
  const [riskPct, setRiskPct] = useState(1);
  const [name, setName] = useState("");
  const now = useNow();

  const field =
    "border-border bg-surface focus:border-brand h-9 w-full rounded-lg border px-2.5 outline-none";
  return (
    <form
      className="border-border bg-surface rounded-2xl border p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const startAt = date ? new Date(`${date}T00:00:00`).getTime() : Date.now() - 90 * DAY;
        const m = marketInfo(symbol)?.displayName ?? symbol;
        const tf = TRADE_INTERVALS.find((i) => i.value === interval)?.label ?? interval;
        onStart({
          id: newId(),
          name:
            name.trim() ||
            `${m} ${tf} from ${new Date(startAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
          symbol,
          interval,
          startAt,
          cursor: 0,
          balance,
          riskPct,
          rr: 2,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          open: [],
          trades: [],
        });
      }}
    >
      <h2 className="font-semibold">New backtest</h2>
      <p className="text-muted mt-1 text-sm">
        Pick a market and a date in the past to replay from.
      </p>
      <div className="mt-4 space-y-3 text-sm">
        <label className="block">
          <span className="text-muted">Market</span>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className={cn(field, "mt-1")}
          >
            {MARKETS.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.displayName} · {m.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="text-muted">Timeframe</span>
          <div className="bg-surface-raised mt-1 grid grid-cols-6 rounded-lg p-0.5">
            {TIMEFRAMES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setInterval(v)}
                aria-pressed={interval === v}
                className={cn(
                  "rounded-md py-1.5 text-xs font-medium",
                  interval === v ? "bg-surface text-foreground shadow-sm" : "text-muted",
                )}
              >
                {TRADE_INTERVALS.find((i) => i.value === v)?.label}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="text-muted">Start from</span>
          <input
            type="date"
            value={date}
            max={now ? isoDay(now - DAY) : undefined}
            onChange={(e) => setDate(e.target.value)}
            className={cn(field, "mt-1")}
          />
          <span className="text-muted mt-1 block text-xs">
            Empty = three months ago. Forex keeps less history on small timeframes.
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-muted">Practice balance ($)</span>
            <input
              type="number"
              min={100}
              step={100}
              value={balance}
              onChange={(e) => setBalance(Math.max(100, Number(e.target.value) || 0))}
              className={cn(field, "mt-1 tabular-nums")}
            />
          </label>
          <label className="block">
            <span className="text-muted">Risk per trade (%)</span>
            <input
              type="number"
              min={0.1}
              max={10}
              step={0.1}
              value={riskPct}
              onChange={(e) => setRiskPct(Math.min(10, Math.max(0.1, Number(e.target.value) || 1)))}
              className={cn(field, "mt-1 tabular-nums")}
            />
          </label>
        </div>
        <label className="block">
          <span className="text-muted">Name (optional)</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Pullback to the 50 EMA"
            className={cn(field, "mt-1")}
          />
        </label>
      </div>
      <button
        type="submit"
        className="bg-brand mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-white"
      >
        <Play className="size-4" /> Start backtest
      </button>
    </form>
  );
}
