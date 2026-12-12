"use client";

/**
 * Backtesting home: start a new backtest (market, timeframe, start date,
 * practice balance, risk) or carry on with a saved one.
 */
import { BacktestTabs } from "@/features/autotest/backtest-tabs";
import { Dices, Eye, FlaskConical, Play, ShieldCheck, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { ConfirmHost, confirmAction } from "@/features/trade/components/confirm-dialog";
import { MARKETS, marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { statsOf, tagStats } from "../backtest-engine";
import { PRESETS, presetById, sizesFor } from "@/features/challenge/rules";
import type { BtChallenge } from "../backtest-challenge";
import { ProofCard } from "./proof-card";
import { TagChip } from "./trade-tags";
import { deleteSession, newId, saveSession, useSessions, type Session } from "../backtest-store";
import { BacktestSession } from "./backtest-session";

const TIMEFRAMES = ["5m", "15m", "30m", "1h", "4h", "1d"];
const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function BacktestView() {
  const sessions = useSessions();
  const [active, setActive] = useState<string | null>(null);
  const current = sessions.find((s) => s.id === active);

  const [compact, setCompact] = useLocalPref<boolean>("jaguar-backtest-compact", false);
  const header = (
    <>
      <PageHeader
        title="Backtesting"
        description="Replay past charts candle by candle and see how your strategy would have done, before you risk anything on it."
      />
      <BacktestTabs />
    </>
  );

  if (current)
    return (
      <>
        {!compact && header}
        <div className={compact ? "" : "mt-6"}>
          <BacktestSession
            key={current.id}
            initial={current}
            onExit={() => setActive(null)}
            compact={compact}
            onCompactChange={setCompact}
          />
        </div>
      </>
    );

  return (
    <>
      {header}
      <div className="mt-6 space-y-4">
        <ConfirmHost />
        <Explainer />
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <NewBacktest onStart={(s) => (saveSession(s), setActive(s.id))} />
          <section className="border-border bg-surface rounded-2xl border p-5">
            <h2 className="font-semibold">Your backtests</h2>
            {sessions.length === 0 ? (
              <div className="text-muted mt-4 flex items-start gap-3 text-sm">
                <FlaskConical className="text-brand-ink mt-0.5 size-5 shrink-0" aria-hidden />
                <p className="leading-relaxed">
                  A backtest replays a past chart candle by candle, so you can practise a strategy
                  on months of history in an afternoon. You only see what a trader saw at the time,
                  take practice trades with a stop, and Jaguar keeps score. It&apos;s separate from
                  your paper account.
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
                            body:
                              s.trades.length === 0
                                ? "It has no trades yet. This can't be undone."
                                : `Its ${s.trades.length} practice trade${s.trades.length === 1 ? " is" : "s are"} removed too. This can't be undone.`,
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
        <Patterns sessions={sessions} />
        <ProofCard trades={sessions.flatMap((s) => s.trades)} />
      </div>
    </>
  );
}

/** Across every backtest: mistakes that keep coming back, and the setups that work. */
function Patterns({ sessions }: { sessions: Session[] }) {
  const all = sessions.flatMap((s) => s.trades.map((t) => ({ ...t, session: s.id })));
  const stats = tagStats(all);
  if (!stats.length) return null;
  const inHowMany = (tag: string) =>
    new Set(all.filter((t) => t.tags?.includes(tag)).map((t) => t.session)).size;
  const mistakes = stats
    .filter((g) => g.mistake && g.trades >= 2)
    .sort((a, b) => a.totalR - b.totalR);
  const setups = stats.filter((g) => !g.mistake && g.trades >= 3).sort((a, b) => b.avgR - a.avgR);
  const r = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}R`;
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <h2 className="font-semibold">Patterns across your backtests</h2>
      <p className="text-muted mt-1 text-sm">
        From the tags on your practice trades. R is what you risked per trade, so different balances
        compare fairly.
      </p>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium">Mistakes that keep coming back</p>
          {mistakes.length === 0 ? (
            <p className="text-muted mt-1 text-sm">
              None repeated yet. Tag a trade with a mistake when it happens, and the repeats show up
              here.
            </p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {mistakes.map((g) => {
                const n = inHowMany(g.tag);
                return (
                  <li key={g.tag} className="flex items-start justify-between gap-3">
                    <span>
                      <TagChip tag={g.tag} />
                      <span className="text-muted block text-xs">
                        {g.trades} trades in {n} backtest{n === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="text-right text-xs">
                      <span
                        className={cn(
                          "block font-semibold tabular-nums",
                          g.totalR < 0 ? "text-loss" : "text-profit",
                        )}
                      >
                        {r(g.totalR)}
                      </span>
                      <span className="text-muted">
                        {g.totalR < 0 ? "what it cost you" : "in total"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div>
          <p className="text-sm font-medium">Your setups, best first</p>
          {setups.length === 0 ? (
            <p className="text-muted mt-1 text-sm">
              Tag 3 or more trades with the same setup to compare them here.
            </p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {setups.map((g) => (
                <li key={g.tag} className="flex items-start justify-between gap-3">
                  <span>
                    <TagChip tag={g.tag} />
                    <span className="text-muted block text-xs">
                      {g.trades} trades · {Math.round(g.winRate)}% won
                    </span>
                  </span>
                  <span className="text-right text-xs">
                    <span
                      className={cn(
                        "block font-semibold tabular-nums",
                        g.avgR > 0 ? "text-profit" : g.avgR < 0 && "text-loss",
                      )}
                    >
                      {r(g.avgR)}
                    </span>
                    <span className="text-muted">a trade</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** What backtesting is, for someone who has never heard the word. */
function Explainer() {
  const points = [
    [
      Eye,
      "Trade the past as if it were live",
      "Pick a date. The chart stops there and hides everything after it. You decide, then reveal the next candles to see what happened.",
    ],
    [
      Target,
      "Find out if your idea works",
      "Take the same kind of trade 30 times or more. The scorecard tells you if it made money, how often it won and how bad the losing streaks got.",
    ],
    [
      ShieldCheck,
      "No risk, and much faster",
      "Months of charts in an afternoon, with a separate practice balance. Your paper account is never touched.",
    ],
  ] as const;
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <h2 className="font-semibold">What is backtesting?</h2>
      <p className="text-muted mt-1 max-w-3xl text-sm">
        Testing a trading idea on old charts before you trust it with money. Professional traders do
        it before trading any new strategy.
      </p>
      <ul className="mt-4 grid gap-4 text-sm lg:grid-cols-3">
        {points.map(([Icon, title, text]) => (
          <li key={title} className="flex gap-3">
            <span className="bg-brand/10 text-brand-ink grid size-9 shrink-0 place-items-center rounded-lg">
              <Icon className="size-4.5" aria-hidden />
            </span>
            <span>
              <span className="font-medium">{title}</span>
              <span className="text-muted block leading-snug">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The time now, read only when Start is pressed. A named helper because the
 * React Compiler's purity check can't tell this event handler from render code.
 */
const clockNow = () => Date.now();

function NewBacktest({ onStart }: { onStart: (s: Session) => void }) {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("1h");
  // The default start: three months back (read on the client when the form is used).
  const [date, setDate] = useState("");
  const [balanceText, setBalanceText] = useState("10000");
  const [riskMode, setRiskMode] = useState<"pct" | "usd">("pct");
  const [riskText, setRiskText] = useState("1");
  // Optional: practise a firm's challenge ("presetId|phase"), with its rules checked each candle.
  const [firmPick, setFirmPick] = useState("");
  // On by default: practice that hides the spread makes a strategy look better than it is.
  const [costs, setCosts] = useState(true);
  const [firmId, phaseText] = firmPick.split("|");
  const firm = firmId ? presetById(firmId) : undefined;
  const paper = usePaperAccount();
  const balance = Number(balanceText) > 0 ? Number(balanceText) : 0;
  const riskNum = Number(riskText) > 0 ? Number(riskText) : 0;
  const riskOk =
    balance > 0 && riskNum > 0 && (riskMode === "usd" ? riskNum <= balance : riskNum <= 100);
  const riskShare = riskMode === "pct" ? riskNum : balance ? (riskNum / balance) * 100 : 0;
  const [name, setName] = useState("");
  const now = useNow();

  /** Build the new backtest from the form (only when you press Start). */
  function start() {
    if (!riskOk) return;
    const at = clockNow();
    const startAt = date ? new Date(`${date}T00:00:00`).getTime() : at - 90 * DAY;
    const m = marketInfo(symbol)?.displayName ?? symbol;
    const tf = TRADE_INTERVALS.find((i) => i.value === interval)?.label ?? interval;
    const challenge: BtChallenge | undefined = firm
      ? { presetId: firm.id, phase: phaseText === "2" ? 2 : 1 }
      : undefined;
    onStart({
      challenge,
      costs,
      id: newId(),
      name:
        name.trim() ||
        `${firm ? `${firm.firmName} ${firm.name}: ` : ""}${m} ${tf} from ${new Date(startAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
      symbol,
      interval,
      startAt,
      cursor: 0,
      balance,
      riskPct: riskMode === "pct" ? riskNum : riskShare,
      riskUsd: riskMode === "usd" ? riskNum : undefined,
      rr: 2,
      createdAt: at,
      updatedAt: at,
      open: [],
      trades: [],
    });
  }

  const field =
    "border-border bg-surface focus:border-brand h-9 w-full rounded-lg border px-2.5 outline-none";
  return (
    <form
      className="border-border bg-surface rounded-2xl border p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start();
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
          <span className="mt-1 flex items-start justify-between gap-2">
            <span className="text-muted text-xs">
              Empty = three months ago. Forex keeps less history on small timeframes.
            </span>
            <button
              type="button"
              disabled={!now}
              onClick={() => {
                // Any day from two years to two weeks ago: you can't pick a stretch you remember.
                const back = 14 + Math.floor(Math.random() * (730 - 14));
                setDate(isoDay(now - back * DAY));
              }}
              title="A random date, so you can't pick a period you already remember"
              className="text-brand-ink flex shrink-0 items-center gap-1 text-xs font-medium hover:underline"
            >
              <Dices className="size-3.5" /> Surprise me
            </button>
          </span>
        </label>
        <label className="block">
          <span className="text-muted">Practise a prop-firm challenge (optional)</span>
          <select
            value={firmPick}
            onChange={(e) => {
              setFirmPick(e.target.value);
              const p = presetById(e.target.value.split("|")[0]);
              // A firm's account sizes: start on 10,000 when it has one, else its smallest.
              if (p) {
                const sizes = sizesFor(p);
                setBalanceText(String(sizes.includes(10_000) ? 10_000 : sizes[0]));
              }
            }}
            className={cn(field, "mt-1")}
          >
            <option value="">No, just my strategy</option>
            {PRESETS.filter((p) => p.steps > 0).flatMap((p) =>
              p.targets.map((t, i) => (
                <option key={`${p.id}|${i + 1}`} value={`${p.id}|${i + 1}`}>
                  {p.firmName} {p.name}
                  {p.steps === 2 ? ` · Phase ${i + 1}` : ""} · target {t}%, daily {p.dailyLossPct}%,
                  max {p.maxLossPct}%
                </option>
              )),
            )}
          </select>
          <span className="text-muted mt-1 block text-xs">
            {firm
              ? `${firm.firmName}'s own rules, checked on every candle: it fails the moment a loss limit is reached and passes at the target with at least ${firm.minDays} trading day${firm.minDays === 1 ? "" : "s"}. Practice is free here; a real challenge's fee is paid to the firm, not to Jaguar.`
              : "Pass a firm's evaluation on past candles before you pay for a real one."}
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={costs}
            onChange={(e) => setCosts(e.target.checked)}
            className="accent-brand mt-0.5 size-4"
          />
          <span>
            <span className="font-medium">Include trading costs</span>
            <span className="text-muted block text-xs">
              The spread, like a real broker: wider around big news and at the 5pm New York rollover
              {firm ? `, plus ${firm.firmName}'s commission` : ""}. Off: the strategy&apos;s results
              with no costs, which always look better than real trading.
            </span>
          </span>
        </label>
        <div>
          <span className="text-muted">Starting balance ($)</span>
          <input
            type="number"
            min={1}
            step="any"
            inputMode="decimal"
            value={balanceText}
            onChange={(e) => setBalanceText(e.target.value)}
            className={cn(field, "mt-1 tabular-nums")}
            aria-label="Starting balance"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {(firm
              ? sizesFor(firm).map((v) => ["$" + v.toLocaleString("en-US"), v] as const)
              : ([
                  ["$1,000", 1000],
                  ["$10,000", 10_000],
                  ["$100,000", 100_000],
                  ["Same as my paper account", Math.round(paper.balance * 100) / 100],
                ] as const)
            ).map(([label, v]) => (
              <button
                key={label}
                type="button"
                onClick={() => setBalanceText(String(v))}
                aria-pressed={balance === v}
                className={cn(
                  "rounded-md border px-2 py-1 text-xs",
                  balance === v
                    ? "border-brand bg-brand/10 font-semibold"
                    : "border-border hover:bg-foreground/[0.04]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-muted mt-1 block text-xs">
            Any amount you like, ideally what you would really trade with. You can change it later.
          </span>
        </div>
        <div>
          <span className="text-muted">Risk per trade</span>
          <div className="mt-1 flex gap-2">
            <input
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={riskText}
              onChange={(e) => setRiskText(e.target.value)}
              className={cn(field, "tabular-nums")}
              aria-label="Risk per trade"
            />
            <div
              className="bg-surface-raised flex shrink-0 rounded-lg p-0.5"
              role="group"
              aria-label="Risk as"
            >
              {(["pct", "usd"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRiskMode(m)}
                  aria-pressed={riskMode === m}
                  className={cn(
                    "rounded-md px-3 text-xs font-medium",
                    riskMode === m ? "bg-surface text-foreground" : "text-muted",
                  )}
                >
                  {m === "pct" ? "% of balance" : "Fixed $"}
                </button>
              ))}
            </div>
          </div>
          <span className="text-muted mt-1 block text-xs">
            {!riskOk
              ? "Enter an amount above 0 and no more than your balance."
              : riskMode === "pct"
                ? `${formatMoney((balance * riskNum) / 100)} a trade, growing and shrinking with the balance.`
                : `${formatMoney(riskNum)} every trade, ${riskShare.toFixed(2)}% of the starting balance.`}
            {riskOk &&
              riskShare > 2 &&
              " Most traders risk 2% or less, so one bad run doesn't wipe them out."}
          </span>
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
        disabled={!riskOk}
        className="bg-brand mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-40"
      >
        <Play className="size-4" /> Start backtest
      </button>
    </form>
  );
}
