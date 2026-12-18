"use client";
/**
 * Automatic backtest (/backtest/auto). Left: build the strategy from plain
 * blocks (or start from a preset). Right: run it on real past candles and
 * read the full report: the result in one sentence, the key figures, the
 * curve, when it wins and loses, and every trade.
 */
import { Play, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { helperOf, isForex, MARKETS } from "@/features/market/symbols";
import { ratesAt } from "@/features/trade/cross-rates";
import { rDistribution } from "@/features/journal/journal-stats";
import { sessionAt } from "@/features/journal/trade-story";
import type { Bar } from "@/features/backtest/backtest-engine";
import { BalanceChart } from "@/features/dashboard/components/balance-chart";
import { GroupTable, Kpi, RChart } from "@/features/reports/reports-page";
import {
  groupBy,
  hourLabel,
  hourOf,
  overview,
  weekdayOf,
  WEEKDAYS,
  type ReportTrade,
} from "@/features/reports/report-stats";
import {
  BLOCKS,
  describe,
  describeShort,
  partRuleOf,
  PRESETS,
  runStrategy,
  type AutoResult,
  type Condition,
  type PartRule,
  type Strategy,
} from "./auto-engine";

const TIMEFRAMES = [
  { value: "15m", label: "15 minutes", ms: 900_000 },
  { value: "1h", label: "1 hour", ms: 3_600_000 },
  { value: "4h", label: "4 hours", ms: 14_400_000 },
  { value: "1d", label: "1 day", ms: 86_400_000 },
] as const;
const LENGTHS = [1000, 3000, 5000] as const;

type Row = [number, string, string, string, string, string];

/** Past candles, newest last. Crypto pages back through Binance 1,000 at a time. */
async function loadBars(
  symbol: string,
  interval: string,
  ms: number,
  count: number,
  onProgress: (got: number) => void,
): Promise<Bar[]> {
  const toBar = (r: Row): Bar => ({
    time: r[0] / 1000,
    open: +r[1],
    high: +r[2],
    low: +r[3],
    close: +r[4],
  });
  // Forex pairs: one call (Kraken / Yahoo answer the newest candles in the window).
  // Gold comes from Binance like crypto, so it pages back from today the same way.
  if (isForex(symbol) && symbol !== "XAU_USD") {
    const start = Date.now() - count * ms * 1.5;
    const rows = await fetchKlines<Row>(
      klinesUrl(symbol, interval, { limit: 5000, startTime: start }),
    );
    return rows.map(toBar).slice(-count);
  }
  let end = Date.now();
  const out: Bar[] = [];
  while (out.length < count) {
    const rows = await fetchKlines<Row>(klinesUrl(symbol, interval, { limit: 1000, endTime: end }));
    if (!rows.length) break;
    out.unshift(...rows.map(toBar));
    onProgress(Math.min(out.length, count));
    end = rows[0][0] - 1;
    if (rows.length < 1000) break;
  }
  return out.slice(-count);
}

/** A typical commission a side: crypto exchanges charge one; most forex accounts charge only the spread. */
const CRYPTO_FEE_PCT = 0.05;
const feeFor = (symbol: string) => (isForex(symbol) ? 0 : CRYPTO_FEE_PCT);
/** The part rule you get when you switch it on: half at 1R, then a stop that can't lose. */
const FIRST_PART: PartRule = { sharePct: 50, atR: 1, breakeven: true };

const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const REASONS: Record<string, string> = {
  target: "Hit the target",
  stop: "Hit the stop",
  signal: "Opposite signal",
  time: "Time limit / end of data",
  breakeven: "Back to the entry (stop moved)",
  manual: "Closed",
};

type Run = { result: AutoResult; bars: Bar[]; symbol: string; tf: string; s: Strategy };

/** A run's headline figures and its balance curve in % (for comparing two runs fairly). */
function summarizeRun(run: Run) {
  const trades: ReportTrade[] = run.result.trades.map((t) => ({
    id: t.id,
    symbol: run.symbol,
    side: t.side,
    entry: t.entry,
    exit: t.exit,
    stopLoss: t.stop,
    initialStopLoss: t.stop,
    size: t.size,
    pnl: t.pnl,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    reason: "manual",
    riskUsd: t.risk,
    fees: t.fees,
  }));
  const ov = overview(trades, run.s.startBalance);
  const curve = [{ time: run.result.from, pct: 0 }];
  let bal = run.s.startBalance;
  for (const t of trades) {
    bal += t.pnl;
    curve.push({ time: t.closedAt, pct: (bal / run.s.startBalance - 1) * 100 });
  }
  curve.push({ time: run.result.to, pct: (run.result.endBalance / run.s.startBalance - 1) * 100 });
  const market = MARKETS.find((m) => m.symbol === run.symbol)?.displayName ?? run.symbol;
  return {
    ov,
    curve,
    pct: (run.result.endBalance / run.s.startBalance - 1) * 100,
    label: `${run.s.name} · ${market} · ${TIMEFRAMES.find((t) => t.value === run.tf)?.label ?? run.tf}`,
  };
}

export function AutoBacktest() {
  const [s, setS] = useState<Strategy>({ ...PRESETS[0], feePct: feeFor("BTCUSDT") });
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [tf, setTf] = useState<(typeof TIMEFRAMES)[number]["value"]>("1h");
  const [length, setLength] = useState<number>(3000);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [got, setGot] = useState(0);
  const [pinned, setPinned] = useState<Run | null>(null);
  const [run, setRun] = useState<{
    result: AutoResult;
    bars: Bar[];
    symbol: string;
    tf: string;
    s: Strategy;
  } | null>(null);

  const set = (patch: Partial<Strategy>) => setS({ ...s, ...patch });
  const setCond = (i: number, c: Condition) =>
    set({ conditions: s.conditions.map((x, j) => (j === i ? c : x)) });

  async function go() {
    setStatus("loading");
    setError("");
    setGot(0);
    setRun(null);
    try {
      const t = TIMEFRAMES.find((x) => x.value === tf)!;
      const all = await loadBars(symbol, tf, t.ms, length, setGot);
      // Cross pairs: the helper market's history over the same days (GBP/JPY
      // needs USD/JPY), so each trade's dollars use the rate of its own day.
      const via = helperOf(symbol);
      const helper = via
        ? new Map([
            [
              via,
              {
                candles: (await loadBars(via, tf, t.ms, length * 2, () => {})).map((b) => ({
                  ...b,
                  time: b.time * 1000,
                })),
              },
            ],
          ])
        : undefined;
      const ratesFor = helper ? (sec: number) => ratesAt(helper, sec * 1000) : undefined;
      // Only the candles the helper history covers: amounts are never guessed.
      const bars = ratesFor ? all.filter((b) => ratesFor(b.time)(via!) !== undefined) : all;
      if (bars.length < 2)
        throw new Error("The dollar rate for this pair couldn't load. Try again.");
      if (bars.length < 300)
        throw new Error(
          "Not enough past candles for this market and timeframe. Try a bigger timeframe.",
        );
      setRun({ result: runStrategy(symbol, bars, s, ratesFor), bars, symbol, tf, s });
      setStatus("done");
    } catch (e) {
      setError((e as Error).message || "Couldn't load past prices.");
      setStatus("error");
    }
  }

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[22rem_1fr]">
      {/* ---- Builder ---- */}
      <section className="border-border bg-surface h-fit rounded-xl border p-4">
        <p className="text-[13px] font-semibold">Start from an idea</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              title={p.about}
              onClick={() => setS({ ...p, feePct: feeFor(symbol) })}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[12px] font-medium",
                s.name === p.name
                  ? "border-brand bg-brand/10"
                  : "border-border hover:bg-foreground/5",
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
        {PRESETS.find((p) => p.name === s.name) && (
          <p className="text-muted mt-1.5 text-[12px] leading-relaxed">
            {PRESETS.find((p) => p.name === s.name)!.about}
          </p>
        )}

        <Divider title="Market and data" />
        <div className="grid grid-cols-3 gap-1.5">
          <Select
            label="Market"
            value={symbol}
            onChange={(v) => {
              setSymbol(v);
              set({ feePct: feeFor(v) });
            }}
            options={MARKETS.map((m) => [m.symbol, m.displayName])}
          />
          <Select
            label="Candles"
            value={tf}
            onChange={(v) => setTf(v as typeof tf)}
            options={TIMEFRAMES.map((t) => [t.value, t.label])}
          />
          <Select
            label="How many"
            value={String(length)}
            onChange={(v) => setLength(Number(v))}
            options={LENGTHS.map((n) => [String(n), n.toLocaleString("en-US")])}
          />
        </div>

        <Divider title="Enter when ALL of these are true" />
        <div className="flex gap-1">
          {(["long", "short", "both"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set({ direction: d })}
              className={cn(
                "h-7 flex-1 rounded-md border text-[12px] font-medium",
                s.direction === d
                  ? "border-brand bg-brand/10"
                  : "border-border hover:bg-foreground/5",
              )}
            >
              {d === "long" ? "Buys" : d === "short" ? "Sells" : "Both"}
            </button>
          ))}
        </div>
        <ul className="mt-2 space-y-1.5">
          {s.conditions.map((c, i) => (
            <li key={i} className="border-border rounded-lg border p-2">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-[12.5px] leading-snug font-medium">{describe(c)}</p>
                <button
                  type="button"
                  aria-label="Remove this rule"
                  onClick={() => set({ conditions: s.conditions.filter((_, j) => j !== i) })}
                  className="text-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {s.direction !== "long" && c.kind !== "hours" && (
                <p className="text-muted text-[11px]">Sells: {describeShort(c).toLowerCase()}</p>
              )}
              <Params c={c} onChange={(x) => setCond(i, x)} />
            </li>
          ))}
        </ul>
        <label className="mt-2 flex items-center gap-1.5">
          <Plus className="text-muted size-3.5" aria-hidden />
          <select
            value=""
            onChange={(e) => {
              const b = BLOCKS[Number(e.target.value)];
              if (b) set({ conditions: [...s.conditions, b.make()], name: "My strategy" });
            }}
            aria-label="Add a rule"
            className="border-border bg-surface h-8 flex-1 rounded-md border px-2 text-[12.5px]"
          >
            <option value="">Add a rule…</option>
            {BLOCKS.map((b, i) => (
              <option key={b.label} value={i}>
                {b.label}
              </option>
            ))}
          </select>
        </label>

        <Divider title="Get out" />
        <div className="grid grid-cols-2 gap-1.5">
          <Select
            label="Stop loss"
            value={s.stop.kind}
            onChange={(v) =>
              set({
                stop:
                  v === "atr"
                    ? { kind: "atr", length: 14, mult: 1.5 }
                    : v === "percent"
                      ? { kind: "percent", pct: 1 }
                      : { kind: "swing", length: 10 },
              })
            }
            options={[
              ["atr", "ATR multiple"],
              ["percent", "% of price"],
              ["swing", "Recent swing"],
            ]}
          />
          {s.stop.kind === "atr" && (
            <Num
              label="× ATR"
              value={s.stop.mult}
              step={0.25}
              onChange={(v) => set({ stop: { kind: "atr", length: 14, mult: v } })}
            />
          )}
          {s.stop.kind === "percent" && (
            <Num
              label="% away"
              value={s.stop.pct}
              step={0.25}
              onChange={(v) => set({ stop: { kind: "percent", pct: v } })}
            />
          )}
          {s.stop.kind === "swing" && (
            <Num
              label="Candles back"
              value={s.stop.length}
              onChange={(v) => set({ stop: { kind: "swing", length: Math.max(2, v) } })}
            />
          )}
          <Num
            label="Target (reward : risk, 0 = none)"
            value={s.rr}
            step={0.5}
            onChange={(v) => set({ rr: Math.max(0, v) })}
          />
          <Num
            label="Close after N candles (0 = never)"
            value={s.maxBars}
            onChange={(v) => set({ maxBars: Math.max(0, v) })}
          />
        </div>
        <label className="mt-2 flex items-center gap-2 text-[12.5px]">
          <input
            type="checkbox"
            checked={s.exitOnOpposite}
            onChange={(e) => set({ exitOnOpposite: e.target.checked })}
            className="accent-brand"
          />
          Also close on the opposite signal
        </label>
        <label className="mt-2 flex items-center gap-2 text-[12.5px]">
          <input
            type="checkbox"
            checked={!!s.part}
            onChange={(e) => set({ part: e.target.checked ? FIRST_PART : undefined })}
            className="accent-brand"
          />
          Close part of the trade early
        </label>
        {s.part && (
          <PartFields
            part={s.part}
            works={!!partRuleOf(s)}
            rr={s.rr}
            onChange={(part) => set({ part })}
          />
        )}

        <Divider title="Money" />
        <div className="grid grid-cols-3 gap-1.5">
          <Num
            label="Start $"
            value={s.startBalance}
            step={100}
            onChange={(v) => set({ startBalance: Math.max(10, v) })}
          />
          <Num
            label="Risk % a trade"
            value={s.riskPct}
            step={0.25}
            onChange={(v) => set({ riskPct: Math.min(10, Math.max(0.1, v)) })}
          />
          <Num
            label="Commission %"
            value={s.feePct}
            step={0.005}
            onChange={(v) => set({ feePct: Math.max(0, v) })}
          />
        </div>
        <label className="mt-2 flex items-center gap-2 text-[12.5px]">
          <input
            type="checkbox"
            checked={!!s.spread}
            onChange={(e) => set({ spread: e.target.checked })}
            className="accent-brand"
          />
          Charge the spread
        </label>
        <p className="text-muted mt-1.5 text-[11.5px] leading-relaxed">
          The spread is the same as on your paper account, and wider around big US news and the 5pm
          New York rollover. Commission is paid on the way in and on every way out: crypto exchanges
          charge about 0.05%, most forex accounts charge none.
        </p>

        <button
          type="button"
          onClick={go}
          disabled={!s.conditions.length || status === "loading"}
          className="bg-brand mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-md text-[13.5px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <Play className="size-4" aria-hidden />{" "}
          {status === "loading"
            ? got
              ? `Loading past prices: ${got.toLocaleString("en-US")} of ${length.toLocaleString("en-US")}`
              : "Loading past prices…"
            : "Run the backtest"}
        </button>
        {!s.conditions.length && (
          <p className="text-muted mt-1.5 text-center text-[12px]">Add at least one rule.</p>
        )}
      </section>

      {/* ---- Results ---- */}
      <section className="min-w-0">
        {status === "error" && (
          <p className="bg-loss/10 text-loss rounded-lg px-3 py-2.5 text-[13px]">{error}</p>
        )}
        {!run && status !== "error" && (
          <div className="border-border bg-surface text-muted grid min-h-80 place-items-center rounded-xl border p-6 text-center text-[13px] leading-relaxed">
            <div>
              <p className="text-foreground text-[15px] font-semibold">
                See how a strategy would have done
              </p>
              <p className="mx-auto mt-1 max-w-md">
                Pick an idea on the left (or build your own), then run it. Jaguar enters at the next
                candle&apos;s open, never with hindsight, and charges the spread and commission.
              </p>
            </div>
          </div>
        )}
        {pinned && run && pinned !== run && (
          <Compare a={pinned} b={run} onClear={() => setPinned(null)} />
        )}
        {run && (
          <div className="mb-3 flex items-center justify-end gap-2">
            {pinned === run ? (
              <p className="text-muted text-[12.5px]">
                Kept as A. Change the rules, market or timeframe, then run again to compare.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setPinned(run)}
                className="border-border hover:bg-foreground/5 h-8 rounded-md border px-3 text-[12.5px] font-medium"
              >
                {pinned ? "Keep this one as A instead" : "Keep to compare with another strategy"}
              </button>
            )}
          </div>
        )}
        {run && <Results run={run} />}
      </section>
    </div>
  );
}

function Results({
  run,
}: {
  run: { result: AutoResult; bars: Bar[]; symbol: string; tf: string; s: Strategy };
}) {
  const { result, bars, symbol, s } = run;
  const data = useMemo(() => {
    const trades: ReportTrade[] = result.trades.map((t) => ({
      id: t.id,
      symbol,
      side: t.side,
      entry: t.entry,
      exit: t.exit,
      stopLoss: t.stop,
      initialStopLoss: t.stop,
      takeProfit: t.target,
      size: t.size,
      pnl: t.pnl,
      openedAt: t.openedAt,
      closedAt: t.closedAt,
      reason:
        t.reason === "target"
          ? "take-profit"
          : t.reason === "stop" || t.reason === "breakeven"
            ? "stop-loss"
            : "manual",
      riskUsd: t.risk,
      fees: t.fees,
    }));
    const ov = overview(trades, s.startBalance);
    let bal = s.startBalance;
    const curve = [{ time: result.from, balance: bal }];
    for (const t of trades) curve.push({ time: t.closedAt, balance: (bal += t.pnl) });
    curve.push({ time: result.to, balance: bal });
    const hold = bars.length
      ? ((bars[bars.length - 1].close - bars[0].close) / bars[0].close) * 100
      : 0;
    const exitRows = groupBy(
      result.trades.map((t) => ({
        ...trades.find((x) => x.id === t.id)!,
        why: t.reason,
      })) as (ReportTrade & { why: string })[],
      (t) => (t as ReportTrade & { why: string }).why,
      (k) => REASONS[k] ?? k,
    );
    return {
      trades,
      ov,
      curve,
      hold,
      spreadCost: result.trades.reduce((sum, t) => sum + t.spreadCost, 0),
      parts: result.trades.filter((t) => t.part).length,
      rDist: rDistribution(trades),
      weekday: groupBy(
        trades,
        (t) => String(weekdayOf(t.openedAt)),
        (k) => WEEKDAYS[Number(k)],
        ["0", "1", "2", "3", "4", "5", "6"],
      ),
      hour: groupBy(
        trades,
        (t) => String(hourOf(t.openedAt)),
        (k) => hourLabel(Number(k)),
        Array.from({ length: 24 }, (_, i) => String(i)),
      ),
      session: groupBy(trades, (t) => sessionAt(t.openedAt), undefined, [
        "Asia",
        "London",
        "London + New York",
        "New York",
        "After New York",
      ]),
      side: groupBy(
        trades,
        (t) => t.side,
        (k) => (k === "buy" ? "Buys" : "Sells"),
        ["buy", "sell"],
      ),
      exits: exitRows,
    };
  }, [result, bars, symbol, s]);
  const { ov } = data;
  const pct = (result.endBalance / s.startBalance - 1) * 100;
  const market = MARKETS.find((m) => m.symbol === symbol)?.displayName ?? symbol;

  return (
    <div>
      <div className="border-border bg-surface rounded-xl border p-4">
        <p className="text-[15px] leading-relaxed">
          From {day(result.from)} to {day(result.to)} on {market} (
          {result.bars.toLocaleString("en-US")} candles), this strategy took{" "}
          <b>{ov.trades} trades</b> and{" "}
          <b className={ov.net >= 0 ? "text-profit" : "text-loss"}>
            {ov.net >= 0 ? "made" : "lost"} {formatMoney(Math.abs(ov.net))} ({pct >= 0 ? "+" : ""}
            {pct.toFixed(1)}%)
          </b>
          , after costs: {formatMoney(data.spreadCost)} of spread and{" "}
          {formatMoney(Math.abs(ov.costs))} of commission.
        </p>
        {!s.spread && (
          <p className="text-muted mt-1 text-[12.5px]">
            The spread is switched off, so a real account would do worse than this.
          </p>
        )}
        {data.parts > 0 && s.part && (
          <p className="text-muted mt-1 text-[12.5px]">
            {data.parts} of {ov.trades} trades closed {s.part.sharePct}% early at {s.part.atR}R. Run
            it again without that to see whether it helps this strategy.
          </p>
        )}
        <p className="text-muted mt-1 text-[12.5px]">
          Simply buying and holding {market} over the same time: {data.hold >= 0 ? "+" : ""}
          {data.hold.toFixed(1)}%. Past results never promise future ones: test it again on another
          market or period before you trust it.
        </p>
        {ov.trades < 30 && ov.trades > 0 && (
          <p className="text-muted mt-1 text-[12.5px]">
            Only {ov.trades} trades: too few to be sure. Load more candles or use a smaller
            timeframe.
          </p>
        )}
      </div>

      {ov.trades > 0 && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Kpi
              label="Win rate"
              value={`${ov.winRate.toFixed(1)}%`}
              sub={`${ov.wins} won, ${ov.losses} lost`}
            />
            <Kpi
              label="Profit factor"
              value={ov.profitFactor === Infinity ? "No losses" : ov.profitFactor.toFixed(2)}
              sub="Won for each $1 lost. Above 1.5 is strong"
            />
            <Kpi
              label="Expectancy"
              value={`${ov.expectancyR >= 0 ? "+" : ""}${ov.expectancyR.toFixed(2)}R`}
              tone={ov.expectancyR}
              sub={`${signed(ov.expectancy)} a trade on average`}
            />
            <Kpi
              label="Biggest drawdown"
              value={`${ov.maxDrawdownPct.toFixed(1)}%`}
              tone={-ov.maxDrawdown}
              sub={`${formatMoney(ov.maxDrawdown)} from a high`}
            />
            <Kpi
              label="Longest streaks"
              value={`${ov.maxWinStreak} won / ${ov.maxLossStreak} lost`}
            />
            <Kpi
              label="Average win / loss"
              value={`${formatMoney(ov.avgWin)} / ${formatMoney(Math.abs(ov.avgLoss))}`}
            />
            <Kpi label="Best / worst trade" value={`${signed(ov.best)} / ${signed(ov.worst)}`} />
            <Kpi
              label="End balance"
              value={formatMoney(result.endBalance)}
              tone={result.endBalance - s.startBalance}
            />
          </div>

          <div className="border-border bg-surface mt-3 rounded-xl border p-4">
            <p className="mb-2 text-[13px] font-semibold">Balance over time</p>
            <BalanceChart points={data.curve} />
          </div>

          <RChart counts={data.rDist} withR={ov.trades} total={ov.trades} />

          <div className="mt-3 grid gap-3 xl:grid-cols-2">
            <GroupTable title="How trades ended" rows={data.exits} />
            <GroupTable title="Buys and sells" rows={data.side} />
            <GroupTable title="By weekday" rows={data.weekday} />
            <GroupTable title="By session" rows={data.session} />
            <GroupTable title="By hour (your time)" rows={data.hour} />
          </div>

          <div className="border-border bg-surface mt-3 overflow-hidden rounded-xl border">
            <p className="border-border border-b px-4 py-2.5 text-[13px] font-semibold">
              Latest trades
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] tabular-nums">
                <thead className="text-muted">
                  <tr className="text-left">
                    {["Opened", "Side", "Entry", "Exit", "Why it ended", "R", "Result"].map((h) => (
                      <th
                        key={h}
                        className={cn(
                          "px-3 py-1.5 font-medium",
                          (h === "R" || h === "Result") && "text-right",
                        )}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {[...result.trades]
                    .reverse()
                    .slice(0, 30)
                    .map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-1.5 whitespace-nowrap">{day(t.openedAt)}</td>
                        <td className="px-3 py-1.5">{t.side === "buy" ? "Buy" : "Sell"}</td>
                        <td className="px-3 py-1.5">{+t.entry.toPrecision(6)}</td>
                        <td className="px-3 py-1.5">{+t.exit.toPrecision(6)}</td>
                        <td className="text-muted px-3 py-1.5">
                          {t.part && "Part closed early, then: "}
                          {REASONS[t.reason]}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {t.r >= 0 ? "+" : ""}
                          {t.r.toFixed(2)}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-1.5 text-right font-medium",
                            t.pnl >= 0 ? "text-profit" : "text-loss",
                          )}
                        >
                          {signed(t.pnl)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** How much to close early, when, and whether the stop then moves to the entry. */
function PartFields({
  part,
  works,
  rr,
  onChange,
}: {
  part: PartRule;
  works: boolean;
  rr: number;
  onChange: (p: PartRule) => void;
}) {
  return (
    <div className="mt-2 pl-6">
      <div className="grid grid-cols-2 gap-1.5">
        <Num
          label="Close this % of it"
          value={part.sharePct}
          step={5}
          onChange={(v) => onChange({ ...part, sharePct: Math.min(99, Math.max(1, v)) })}
        />
        <Num
          label="When up (× risk)"
          value={part.atR}
          step={0.25}
          onChange={(v) => onChange({ ...part, atR: Math.max(0.1, v) })}
        />
      </div>
      <label className="mt-2 flex items-center gap-2 text-[12.5px]">
        <input
          type="checkbox"
          checked={part.breakeven}
          onChange={(e) => onChange({ ...part, breakeven: e.target.checked })}
          className="accent-brand"
        />
        Then move the stop to the entry
      </label>
      {!works && (
        <p className="text-muted mt-1.5 text-[11.5px]">
          Your target is {rr}× the risk, so this part would never close first. Pick a smaller
          number.
        </p>
      )}
    </div>
  );
}

function Divider({ title }: { title: string }) {
  return (
    <p className="text-muted mt-4 mb-1.5 text-[10.5px] font-semibold tracking-[0.08em] uppercase">
      {title}
    </p>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="min-w-0">
      <span className="text-muted block text-[11px]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border-border bg-surface mt-0.5 h-8 w-full rounded-md border px-1.5 text-[12.5px]"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

function Num({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <label className="min-w-0">
      <span className="text-muted block text-[11px] leading-tight">{label}</span>
      <input
        type="number"
        value={value}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="border-border focus:border-brand mt-0.5 h-8 w-full rounded-md border bg-transparent px-2 text-[12.5px] outline-none"
      />
    </label>
  );
}

/** The numbers of one rule (lengths, levels, hours), edited in place. */
function Params({ c, onChange }: { c: Condition; onChange: (c: Condition) => void }) {
  const LABELS: Record<string, string> = {
    fast: "Fast",
    slow: "Slow",
    length: "Length",
    level: "Level",
    signal: "Signal",
    mult: "Multiplier",
    from: "From (UTC)",
    to: "To (UTC)",
  };
  const entries = Object.entries(c).filter(([k]) => k !== "kind");
  return (
    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
      {entries.map(([k, v]) =>
        k === "ma" ? (
          <Select
            key={k}
            label="Average"
            value={String(v)}
            onChange={(x) => onChange({ ...c, ma: x } as Condition)}
            options={[
              ["ema", "EMA"],
              ["sma", "SMA"],
            ]}
          />
        ) : (
          <Num
            key={k}
            label={LABELS[k] ?? k}
            value={Number(v)}
            step={k === "mult" ? 0.5 : 1}
            onChange={(x) =>
              onChange({
                ...c,
                [k]:
                  k === "from" || k === "to"
                    ? Math.min(23, Math.max(0, x))
                    : Math.max(k === "mult" ? 0.1 : 1, x),
              } as Condition)
            }
          />
        ),
      )}
    </div>
  );
}

/** A vs B: the headline figures side by side, the better one marked, and both curves in %. */
function Compare({ a, b, onClear }: { a: Run; b: Run; onClear: () => void }) {
  const A = summarizeRun(a);
  const B = summarizeRun(b);
  const pf = (x: number) => (x === Infinity ? 99 : x);
  const rows: {
    label: string;
    a: number;
    b: number;
    show: (x: number) => string;
    higher: boolean;
  }[] = [
    {
      label: "Result",
      a: A.pct,
      b: B.pct,
      show: (x) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}%`,
      higher: true,
    },
    { label: "Trades", a: A.ov.trades, b: B.ov.trades, show: (x) => String(x), higher: true },
    {
      label: "Win rate",
      a: A.ov.winRate,
      b: B.ov.winRate,
      show: (x) => `${x.toFixed(1)}%`,
      higher: true,
    },
    {
      label: "Profit factor",
      a: pf(A.ov.profitFactor),
      b: pf(B.ov.profitFactor),
      show: (x) => (x === 99 ? "No losses" : x.toFixed(2)),
      higher: true,
    },
    {
      label: "Expectancy",
      a: A.ov.expectancyR,
      b: B.ov.expectancyR,
      show: (x) => `${x >= 0 ? "+" : ""}${x.toFixed(2)}R`,
      higher: true,
    },
    {
      label: "Biggest drawdown",
      a: A.ov.maxDrawdownPct,
      b: B.ov.maxDrawdownPct,
      show: (x) => `${x.toFixed(1)}%`,
      higher: false,
    },
    {
      label: "Longest losing streak",
      a: A.ov.maxLossStreak,
      b: B.ov.maxLossStreak,
      show: (x) => String(x),
      higher: false,
    },
  ];
  const sameData = a.symbol === b.symbol && a.tf === b.tf && a.result.from === b.result.from;
  return (
    <div className="border-border bg-surface mb-4 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold">A vs B</p>
          {!sameData && (
            <p className="text-muted mt-0.5 text-[12px]">
              Different market, timeframe or period: compare with care.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="text-muted hover:text-foreground text-[12.5px]"
        >
          Stop comparing
        </button>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums">
          <thead className="text-muted text-left">
            <tr>
              <th className="py-1.5 pr-3 font-medium" />
              <th className="px-3 py-1.5 font-medium">
                <span className="text-foreground font-semibold">A</span> {A.label}
              </th>
              <th className="px-3 py-1.5 font-medium">
                <span className="text-foreground font-semibold">B</span> {B.label}
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {rows.map((r) => {
              const winner = r.a === r.b ? null : (r.higher ? r.a > r.b : r.a < r.b) ? "a" : "b";
              return (
                <tr key={r.label}>
                  <td className="text-muted py-1.5 pr-3">{r.label}</td>
                  {(["a", "b"] as const).map((k) => (
                    <td key={k} className={cn("px-3 py-1.5", winner === k && "font-semibold")}>
                      {r.show(r[k])}
                      {winner === k && r.label !== "Trades" && (
                        <span className="bg-foreground/[0.06] text-muted ml-2 rounded px-1.5 py-0.5 text-[10.5px] font-medium">
                          better
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TwoCurves a={A.curve} b={B.curve} />
    </div>
  );
}

/** Both balance curves in %, on one chart: A solid, B dashed. */
function TwoCurves({
  a,
  b,
}: {
  a: { time: number; pct: number }[];
  b: { time: number; pct: number }[];
}) {
  const W = 800;
  const H = 180;
  const all = [...a, ...b];
  const t0 = Math.min(...all.map((p) => p.time));
  const t1 = Math.max(...all.map((p) => p.time));
  let lo = Math.min(0, ...all.map((p) => p.pct));
  let hi = Math.max(0, ...all.map((p) => p.pct));
  const pad = (hi - lo) * 0.1 || 1;
  lo -= pad;
  hi += pad;
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  const path = (pts: { time: number; pct: number }[]) =>
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(1)} ${y(p.pct).toFixed(1)}`).join(" ");
  return (
    <div className="mt-3">
      <div className="text-muted flex gap-4 text-[11.5px]">
        <span className="flex items-center gap-1.5">
          <span className="bg-brand h-0.5 w-5" /> A
        </span>
        <span className="flex items-center gap-1.5">
          <span className="border-foreground/60 w-5 border-t-2 border-dashed" /> B
        </span>
        <span className="ml-auto">Balance change, %</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 h-44 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label="A and B balance curves"
      >
        <line
          x1={0}
          x2={W}
          y1={y(0)}
          y2={y(0)}
          className="stroke-border"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={path(a)}
          fill="none"
          className="stroke-brand"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={path(b)}
          fill="none"
          className="stroke-foreground/60"
          strokeWidth={2}
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
