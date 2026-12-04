"use client";

/**
 * One backtest: replay past candles and practise your strategy on them.
 *
 *   [ chart: candles up to the replay point            ] [ order ticket   ]
 *   [ play / next candle / speed / date                ] [ open trades    ]
 *   [ scorecard + every trade                                            ]
 *
 * Everything is saved as you go (backtest-store.ts), so you can leave and
 * carry on later from the same candle.
 */
import {
  ArrowLeft,
  ChevronRight,
  Crosshair,
  Loader2,
  Pause,
  Play,
  StepForward,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  closeTrade,
  sizeFor,
  statsOf,
  stepBar,
  stopValid,
  targetFor,
  type Bar,
  type BtOpen,
  type Side,
} from "../backtest-engine";
import { newId, saveSession, type Session } from "../backtest-store";
import { BacktestChart } from "./backtest-chart";

type Row = [number, string, string, string, string, ...unknown[]];
const toBar = (r: Row): Bar => ({
  time: Math.floor(r[0] / 1000),
  open: +r[1],
  high: +r[2],
  low: +r[3],
  close: +r[4],
});

const SPEEDS = [1, 2, 5, 10];
const RRS = [0, 1, 1.5, 2, 3];
const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const pnlClass = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");

/** How many candles are revealed: every candle up to the cursor. */
function countShown(bars: Bar[], cursor: number) {
  let n = 0;
  while (n < bars.length && bars[n].time <= cursor) n++;
  return Math.max(1, n);
}

export function BacktestSession({ initial, onExit }: { initial: Session; onExit: () => void }) {
  const [s, setS] = useState(initial);
  const [bars, setBars] = useState<Bar[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [end, setEnd] = useState(false); // no more history after the last candle
  const moreLoading = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [side, setSide] = useState<Side>("buy");
  const [stopText, setStopText] = useState("");
  const [picking, setPicking] = useState(false);
  const barsRef = useRef(bars);
  useEffect(() => {
    barsRef.current = bars;
  }, [bars]);

  const name = marketInfo(s.symbol)?.displayName ?? s.symbol;
  const tf = TRADE_INTERVALS.find((i) => i.value === s.interval);

  // Save every change (this browser only).
  useEffect(() => {
    saveSession(s);
  }, [s]);

  // ---- History: some candles before the start for context, then the replay ----
  useEffect(() => {
    const ac = new AbortController();
    (async () => {
      try {
        const [before, after] = await Promise.all([
          fetchKlines<Row>(
            klinesUrl(s.symbol, s.interval, { limit: 200, endTime: s.startAt - 1 }),
            ac.signal,
          ),
          fetchKlines<Row>(
            klinesUrl(s.symbol, s.interval, { limit: 1000, startTime: s.startAt }),
            ac.signal,
          ),
        ]);
        const all = [...before, ...after].map(toBar);
        // De-duplicate (sources can overlap at the seam) and sort.
        const seen = new Set<number>();
        const list = all
          .filter((b) => (seen.has(b.time) ? false : (seen.add(b.time), true)))
          .sort((a, b) => a.time - b.time);
        if (list.length < 2) throw new Error("No candles for this date. Try a more recent start.");
        setBars(list);
        setEnd(after.length < 1000);
        // A new session starts at the last candle before the chosen date.
        setS((prev) =>
          prev.cursor ? prev : { ...prev, cursor: list[Math.max(0, before.length - 1)].time },
        );
        setStatus("ready");
      } catch (e) {
        if (ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Prices couldn't load.");
        setStatus("error");
      }
    })();
    return () => ac.abort();
    // The session's market and start never change once it exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = bars.length ? countShown(bars, s.cursor) : 0;
  const last = bars[shown - 1];
  const atEnd = shown >= bars.length;

  // Load the next batch of candles before the replay runs out.
  useEffect(() => {
    if (status !== "ready" || end || moreLoading.current || bars.length - shown > 30) return;
    moreLoading.current = true;
    const from = bars[bars.length - 1].time * 1000 + 1;
    fetchKlines<Row>(klinesUrl(s.symbol, s.interval, { limit: 1000, startTime: from }))
      .then((rows) => {
        const more = rows.map(toBar).filter((b) => b.time > bars[bars.length - 1].time);
        if (!more.length) setEnd(true);
        else setBars((b) => [...b, ...more]);
      })
      .catch(() => setEnd(true))
      .finally(() => {
        moreLoading.current = false;
      });
  }, [status, end, bars, shown, s.symbol, s.interval]);

  // ---- Replay: reveal the next candle and let it hit stops / targets ----
  const step = useCallback(() => {
    setS((prev) => {
      const all = barsRef.current;
      const i = countShown(all, prev.cursor);
      const bar = all[i];
      if (!bar) return prev;
      const r = stepBar(prev.symbol, prev.open, bar);
      return { ...prev, cursor: bar.time, open: r.open, trades: [...prev.trades, ...r.closed] };
    });
  }, []);

  // Playing stops by itself at the last candle.
  const running = playing && !atEnd;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(step, 1000 / speed);
    return () => clearInterval(id);
  }, [running, speed, step]);

  // Right arrow = next candle (when you're not typing in a box).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select");
      if (e.key === "ArrowRight" && !typing) {
        e.preventDefault();
        step();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  // ---- Numbers ----
  const stats = useMemo(() => statsOf(s.trades, s.balance), [s.trades, s.balance]);
  const balance = stats.balance;
  const riskUsd = (balance * s.riskPct) / 100;
  const entry = last?.close;
  const stop = Number(stopText);
  const valid = entry !== undefined && stopText !== "" && stopValid(side, entry, stop);
  const target = valid && s.rr > 0 ? targetFor(side, entry, stop, s.rr) : undefined;
  const size = valid ? sizeFor(s.symbol, riskUsd, entry, stop) : 0;
  const stopProblem =
    entry !== undefined && stopText !== "" && !valid
      ? side === "buy"
        ? "For a buy, the stop goes below the price."
        : "For a sell, the stop goes above the price."
      : "";

  function place() {
    if (!valid || !last) return;
    const t: BtOpen = {
      id: newId(),
      side,
      entry: last.close,
      stop,
      target,
      size,
      risk: riskUsd,
      openedAt: last.time,
    };
    setS((prev) => ({ ...prev, open: [...prev.open, t] }));
    setStopText("");
  }

  function closeNow(id: string) {
    if (!last) return;
    setS((prev) => {
      const t = prev.open.find((x) => x.id === id);
      if (!t) return prev;
      return {
        ...prev,
        open: prev.open.filter((x) => x.id !== id),
        trades: [...prev.trades, closeTrade(prev.symbol, t, last.close, last.time, "manual")],
      };
    });
  }

  /** Quick stops: just past the last candle, or past the last 10 candles' extreme. */
  const quickStop = (n: number) => {
    const win = bars.slice(Math.max(0, shown - n), shown);
    if (!win.length) return;
    const pad = (last?.close ?? 0) * 0.0002;
    const v =
      side === "buy"
        ? Math.min(...win.map((b) => b.low)) - pad
        : Math.max(...win.map((b) => b.high)) + pad;
    setStopText(String(+v.toPrecision(8)));
  };

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="border-border hover:bg-foreground/[0.04] grid size-9 shrink-0 place-items-center rounded-lg border"
            aria-label="Back to your backtests"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div className="min-w-0">
            <p className="truncate font-semibold">{s.name}</p>
            <p className="text-muted text-sm">
              {name} · {tf?.name ?? s.interval} candles · practice balance {formatMoney(s.balance)}
            </p>
          </div>
        </div>
        <p className="text-muted text-sm">
          Saved automatically. No fees or spread: the results show the strategy itself.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Chart + replay controls */}
        <section className="border-border bg-surface flex flex-col overflow-hidden rounded-2xl border">
          <div className="relative h-[460px] lg:h-[540px]">
            {status === "ready" ? (
              <BacktestChart
                bars={bars}
                shown={shown}
                open={s.open}
                trades={s.trades}
                draft={{ stop: valid ? stop : undefined, target }}
                onPickPrice={
                  picking
                    ? (p) => {
                        setStopText(String(+p.toPrecision(8)));
                        setPicking(false);
                      }
                    : undefined
                }
              />
            ) : (
              <div className="text-muted grid h-full place-items-center p-6 text-center text-sm">
                {status === "loading" ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" /> Loading past candles…
                  </span>
                ) : (
                  error
                )}
              </div>
            )}
            {picking && (
              <p className="bg-surface-raised border-border absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border px-3 py-1.5 text-sm">
                Click the chart where your stop goes
              </p>
            )}
          </div>
          <div className="border-border flex flex-wrap items-center gap-2 border-t p-3">
            <button
              type="button"
              onClick={() => setPlaying(!running)}
              disabled={status !== "ready" || atEnd}
              className="bg-brand flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              {running ? <Pause className="size-4" /> : <Play className="size-4" />}
              {running ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={step}
              disabled={status !== "ready" || atEnd}
              title="Next candle (right arrow key)"
              className="border-border hover:bg-foreground/[0.04] flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-40"
            >
              <StepForward className="size-4" /> Next candle
            </button>
            <div
              className="bg-surface-raised flex rounded-lg p-0.5"
              role="group"
              aria-label="Speed"
            >
              {SPEEDS.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setSpeed(x)}
                  aria-pressed={speed === x}
                  title={`${x} candle${x > 1 ? "s" : ""} a second`}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-xs font-medium",
                    speed === x ? "bg-surface text-foreground shadow-sm" : "text-muted",
                  )}
                >
                  {x}x
                </button>
              ))}
            </div>
            <span className="text-muted ml-auto text-sm tabular-nums">
              {last
                ? new Date(last.time * 1000).toLocaleString(undefined, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : ""}
              {atEnd && end && status === "ready" && " · up to today, nothing more to replay"}
            </span>
          </div>
        </section>

        {/* Order ticket + open trades */}
        <div className="flex flex-col gap-4">
          <section className="border-border bg-surface rounded-2xl border p-4">
            <h2 className="flex items-center gap-1.5 font-semibold">
              New practice trade
              <InfoTip title="How practice trades work">
                You enter at the close of the last candle on the chart. Pick your stop; the size is
                set so hitting it loses exactly your risk. Then replay: each new candle checks your
                stop and target. If one candle touches both, Jaguar counts the stop (we can&apos;t
                see inside a candle, so it assumes the worse).
              </InfoTip>
            </h2>
            <div className="bg-surface-raised mt-3 grid grid-cols-2 rounded-lg p-0.5">
              {(["buy", "sell"] as const).map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setSide(x)}
                  aria-pressed={side === x}
                  className={cn(
                    "rounded-md py-1.5 text-sm font-semibold",
                    side === x ? "bg-surface shadow-sm" : "text-muted",
                    side === x && (x === "buy" ? "text-profit" : "text-loss"),
                  )}
                >
                  {x === "buy" ? "Buy" : "Sell"}
                </button>
              ))}
            </div>
            <p className="text-muted mt-3 flex justify-between text-sm">
              Entry (last close)
              <span className="text-foreground tabular-nums">
                {entry !== undefined ? formatQuote(entry) : "-"}
              </span>
            </p>
            <label className="mt-3 block text-sm">
              <span className="text-muted">Stop loss</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={stopText}
                  onChange={(e) => setStopText(e.target.value)}
                  placeholder="Price"
                  className="border-border bg-surface focus:border-brand h-9 min-w-0 flex-1 rounded-lg border px-2.5 tabular-nums outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPicking(!picking)}
                  aria-pressed={picking}
                  title="Click the chart to set the stop"
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg border",
                    picking
                      ? "border-brand bg-brand/10"
                      : "border-border hover:bg-foreground/[0.04]",
                  )}
                >
                  <Crosshair className="size-4" />
                </button>
              </div>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => quickStop(1)}
                className="border-border hover:bg-foreground/[0.04] rounded-md border px-2 py-1 text-xs"
              >
                Past last candle
              </button>
              <button
                type="button"
                onClick={() => quickStop(10)}
                className="border-border hover:bg-foreground/[0.04] rounded-md border px-2 py-1 text-xs"
              >
                Past last 10 candles
              </button>
            </div>
            {stopProblem && <p className="text-loss mt-1.5 text-xs">{stopProblem}</p>}

            <div className="mt-3 text-sm">
              <span className="text-muted">Target</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {RRS.map((rr) => (
                  <button
                    key={rr}
                    type="button"
                    onClick={() => setS((p) => ({ ...p, rr }))}
                    aria-pressed={s.rr === rr}
                    className={cn(
                      "rounded-md border px-2 py-1 text-xs",
                      s.rr === rr
                        ? "border-brand bg-brand/10 font-semibold"
                        : "border-border hover:bg-foreground/[0.04]",
                    )}
                  >
                    {rr ? `1 : ${rr}` : "None"}
                  </button>
                ))}
              </div>
            </div>

            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Risk ({s.riskPct}%)</dt>
                <dd className="tabular-nums">{formatMoney(riskUsd)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Target price</dt>
                <dd className="tabular-nums">{target !== undefined ? formatQuote(target) : "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Size</dt>
                <dd className="tabular-nums">{valid ? +size.toPrecision(4) : "-"}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={place}
              disabled={!valid}
              className={cn(
                "mt-3 h-10 w-full rounded-lg text-sm font-semibold text-white disabled:opacity-40",
                side === "buy" ? "bg-profit" : "bg-loss",
              )}
            >
              {valid
                ? `${side === "buy" ? "Buy" : "Sell"} at ${formatQuote(entry!)}`
                : "Set a stop to trade"}
            </button>
          </section>

          <section className="border-border bg-surface rounded-2xl border p-4">
            <h2 className="font-semibold">Open ({s.open.length})</h2>
            {s.open.length === 0 ? (
              <p className="text-muted mt-2 text-sm">No open practice trades.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {s.open.map((t) => {
                  const now = last
                    ? closeTrade(s.symbol, t, last.close, last.time, "manual")
                    : undefined;
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        <span
                          className={cn(
                            "font-medium",
                            t.side === "buy" ? "text-profit" : "text-loss",
                          )}
                        >
                          {t.side === "buy" ? "Buy" : "Sell"}
                        </span>{" "}
                        <span className="text-muted tabular-nums">{formatQuote(t.entry)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {now && (
                          <span className={cn("tabular-nums", pnlClass(now.pnl))}>
                            {now.r >= 0 ? "+" : ""}
                            {now.r.toFixed(2)}R
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => closeNow(t.id)}
                          className="border-border hover:bg-foreground/[0.04] rounded-md border px-2 py-1 text-xs"
                        >
                          Close
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Scorecard session={s} stats={stats} />
    </div>
  );
}

function Scorecard({ session: s, stats }: { session: Session; stats: ReturnType<typeof statsOf> }) {
  const items: [string, string, string?, string?][] = [
    ["Balance", formatMoney(stats.balance)],
    ["Net result", signed(stats.netPnl), pnlClass(stats.netPnl)],
    ["Trades", String(stats.trades)],
    ["Win rate", stats.winRate === undefined ? "-" : `${Math.round(stats.winRate)}%`],
    [
      "Avg R",
      stats.avgR === undefined ? "-" : `${stats.avgR >= 0 ? "+" : ""}${stats.avgR.toFixed(2)}R`,
      stats.avgR === undefined ? "" : pnlClass(stats.avgR),
      "What each trade earned on average, in units of what you risked. Above 0 means the strategy makes money over many trades.",
    ],
    [
      "Profit factor",
      stats.profitFactor === undefined
        ? "-"
        : stats.profitFactor === Infinity
          ? "No losses"
          : stats.profitFactor.toFixed(2),
      "",
      "Money won divided by money lost. Above 1 is profitable.",
    ],
    [
      "Biggest drop",
      `${stats.maxDrawdownPct.toFixed(1)}%`,
      "",
      "The largest fall from a high point of the balance. It tells you how painful the strategy's bad patches are.",
    ],
    [
      "Losses in a row",
      String(stats.longestLosingRun),
      "",
      "The longest losing streak. Expect at least this many in a row when you trade it for real.",
    ],
  ];
  const recent = [...s.trades].sort((a, b) => b.openedAt - a.openedAt);
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Scorecard</h2>
        {stats.trades > 0 && stats.trades < 30 && (
          <span className="text-muted text-xs">
            {stats.trades} of 30 trades: results start to mean something around 30
          </span>
        )}
      </div>
      <div className="border-border bg-border mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4">
        {items.map(([label, value, cls, tip]) => (
          <div key={label} className="bg-surface p-3">
            <p className="text-muted flex items-center gap-1 text-xs">
              {label}
              {tip && <InfoTip title={label}>{tip}</InfoTip>}
            </p>
            <p className={cn("mt-1 font-semibold tabular-nums", cls)}>{value}</p>
          </div>
        ))}
      </div>
      {stats.curve.length > 2 && <Curve values={stats.curve} />}
      {recent.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead className="text-muted text-left text-xs">
            <tr>
              <th className="py-1.5 font-medium">Opened</th>
              <th className="py-1.5 font-medium">Side</th>
              <th className="py-1.5 text-right font-medium">Entry</th>
              <th className="py-1.5 text-right font-medium">Exit</th>
              <th className="hidden py-1.5 pl-6 font-medium sm:table-cell">How it ended</th>
              <th className="py-1.5 text-right font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {recent.slice(0, 50).map((t) => (
              <tr key={t.id} className="border-border border-t">
                <td className="py-1.5">
                  {new Date(t.openedAt * 1000).toLocaleString(undefined, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </td>
                <td className={t.side === "buy" ? "text-profit" : "text-loss"}>
                  {t.side === "buy" ? "Buy" : "Sell"}
                </td>
                <td className="text-right tabular-nums">{formatQuote(t.entry)}</td>
                <td className="text-right tabular-nums">{formatQuote(t.exit)}</td>
                <td className="text-muted hidden pl-6 sm:table-cell">
                  {t.reason === "target"
                    ? "Target hit"
                    : t.reason === "stop"
                      ? "Stopped out"
                      : "Closed by you"}
                </td>
                <td className={cn("text-right tabular-nums", pnlClass(t.pnl))}>
                  {signed(t.pnl)}{" "}
                  <span className="text-muted text-xs">
                    {t.r >= 0 ? "+" : ""}
                    {t.r.toFixed(1)}R
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {recent.length === 0 && (
        <p className="text-muted mt-4 flex items-center gap-1 text-sm">
          Place a practice trade, then press Play or Next candle{" "}
          <ChevronRight className="size-3.5" /> your results build up here.
        </p>
      )}
    </section>
  );
}

/** The practice balance after each trade. */
function Curve({ values }: { values: number[] }) {
  const W = 600;
  const H = 70;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 4) - 2;
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="mt-4 h-16 w-full"
      role="img"
      aria-label="Practice balance after each trade"
    >
      <path d={`${d}L${W},${H}L0,${H}Z`} className="fill-brand/10" />
      <path
        d={d}
        fill="none"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        className="stroke-brand"
      />
    </svg>
  );
}
