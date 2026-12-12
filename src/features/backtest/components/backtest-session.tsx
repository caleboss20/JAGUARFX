"use client";

/**
 * One backtest, laid out like the Trade screen so nothing is new to learn:
 *
 *   [ How backtesting works: 3 steps (can be hidden)                      ]
 *   [ the Trade chart: timeframes, drawings, indicators ] [ order panel   ]
 *   [ replay bar: Play / Next candle / Skip / speed / date ]              ]
 *   [ open trades and waiting orders ] [ scorecard + every trade          ]
 *
 * The chart only has the candles up to the replay point, so there's no
 * peeking. The replay point is kept as a time (`until`), which lets you switch
 * timeframe in the middle of a backtest. Everything is saved as you go.
 */
import {
  ArrowLeft,
  CircleHelp,
  FastForward,
  Loader2,
  Pause,
  Play,
  StepForward,
  Tag,
  CalendarClock,
  Check,
  ChevronsDown,
  ChevronsUp,
  Columns2,
  PanelRightClose,
  PanelRightOpen,
  X,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import {
  helperOf,
  marketInfo,
  TRADE_INTERVALS,
  withRates,
  type TradeInterval,
} from "@/features/market/symbols";
import { ratesAt } from "@/features/trade/cross-rates";
import { useHelperBars } from "../use-helper-bars";
import {
  TradeChart,
  type BacktestBar,
  type ChartLine,
  type ChartMarker,
  type PlaceKind,
} from "@/features/trade/components/trade-chart";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { confirmAction } from "@/features/trade/components/confirm-dialog";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  closeTrade,
  sessionStats,
  sizeFor,
  statsOf,
  stepBar,
  stopValid,
  tagStats,
  targetFor,
  type BtOpen,
  type BtPending,
  type Side,
} from "../backtest-engine";
import { newId, saveSession, type Session } from "../backtest-store";
import { pastEvents } from "../past-events";
import {
  challengeAfterBar,
  challengeLocked,
  challengeResultLine,
  readChallenge,
  type BtChallenge,
} from "../backtest-challenge";
import { money, presetById } from "@/features/challenge/rules";
import {
  backtestSpread,
  closePrice,
  commissionFor,
  entryPrice,
  spreadWords,
} from "../backtest-costs";
import { CompanionChart } from "./companion-chart";
import { MonteCarloCard } from "./monte-carlo-card";
import { TagChip, TagPicker } from "./trade-tags";

type Row = [number, string, string, string, string, string, ...unknown[]];
const toBar = (r: Row): BacktestBar => ({
  time: Math.floor(r[0] / 1000),
  open: +r[1],
  high: +r[2],
  low: +r[3],
  close: +r[4],
  volume: +r[5],
});

type OrderType = "market" | "limit" | "stop";
/** A sensible bigger-picture timeframe for the second chart. */
const HIGHER: Record<string, string> = {
  "1m": "15m",
  "5m": "1h",
  "15m": "4h",
  "30m": "4h",
  "1h": "4h",
  "4h": "1d",
  "1d": "1w",
};
const SPEEDS = [1, 2, 5, 10];
const RRS = [1, 1.5, 2, 3];
const signed = (n: number) => (n > 0 ? "+" : "") + formatMoney(n);
const pnlClass = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");
const round = (n: number) => +n.toPrecision(8);

/** Candle length in seconds (monthly charts can't be backtested: months differ in length). */
const tfSeconds = (interval: string) =>
  (TRADE_INTERVALS.find((i) => i.value === interval)?.ms ?? 0) / 1000;

/** How many candles have fully closed by `until`. */
/** Candles loaded before the replay point: the most one request returns. */
const HISTORY_BEFORE = 1000;
/** Going forward loads at most this many pages of 1,000 candles in one jump. */
const JUMP_PAGES = 20;

/** A time (UNIX seconds) as the value a datetime-local input shows, in your time zone. */
function toInputValue(sec: number) {
  const d = new Date(sec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function countShown(bars: BacktestBar[], until: number, tf: number) {
  let n = 0;
  while (n < bars.length && bars[n].time + tf <= until) n++;
  return n;
}

/** "3 h 20 min" until something, in replay time. */
const fmtIn = (ms: number) => {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  const d = Math.round(h / 24);
  return d === 1 ? "about 1 day" : `about ${d} days`;
};

const fmtDate = (sec: number) =>
  new Date(sec * 1000).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function BacktestSession({
  initial,
  onExit,
  compact = false,
  onCompactChange,
}: {
  initial: Session;
  onExit: () => void;
  /** Top of the page folded away (page title, this header, the explanation) for more chart. */
  compact?: boolean;
  onCompactChange?: (compact: boolean) => void;
}) {
  // Older saves kept the last candle's start time; turn it into "revealed until".
  const [s, setS] = useState<Session>(() => ({
    ...initial,
    until:
      initial.until ??
      (initial.cursor ? initial.cursor + tfSeconds(initial.interval) : initial.startAt / 1000),
    pending: initial.pending ?? [],
    challenge: readChallenge(initial.challenge),
  }));
  const until = s.until!;
  const tf = tfSeconds(s.interval);
  const [bars, setBars] = useState<BacktestBar[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [error, setError] = useState("");
  const [end, setEnd] = useState(false);
  const moreLoading = useRef(false);
  /** Bumped to load the history again around a new replay point (going back in time). */
  const [reloadKey, setReloadKey] = useState(0);
  const [goToOpen, setGoToOpen] = useState(false);
  const [goToText, setGoToText] = useState("");
  const [jumping, setJumping] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showHelp, setShowHelp] = useLocalPref<boolean>("jaguar-backtest-help", true);
  const [showEvents, setShowEvents] = useLocalPref<boolean>("jaguar-backtest-events", true);
  const [split, setSplit] = useLocalPref<boolean>("jaguar-backtest-split", false);
  const [orderOpen, setOrderOpen] = useLocalPref<boolean>("jaguar-backtest-order-open", true);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [focus, setFocus] = useState<{ key: string; from: number; to: number }>();
  const barsRef = useRef(bars);
  useEffect(() => {
    barsRef.current = bars;
  }, [bars]);

  // Order panel
  const [side, setSide] = useState<Side>("buy");
  const [type, setType] = useState<OrderType>("market");
  const [entryText, setEntryText] = useState("");
  const [stopText, setStopText] = useState("");
  const [tpMode, setTpMode] = useState<"rr" | "price" | "none">("rr");
  const [tpText, setTpText] = useState("");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [placeMode, setPlaceMode] = useState<PlaceKind | null>(null);

  const name = marketInfo(s.symbol)?.displayName ?? s.symbol;
  const loadKey = `${s.symbol}|${s.interval}`;
  const status = error ? "error" : loadedFor === loadKey ? "ready" : "loading";

  useEffect(() => {
    saveSession(s);
  }, [s]);

  // ---- History around the replay point, for the current timeframe ----
  // Loaded when the backtest opens and again when you switch timeframe.
  const untilRef = useRef(until);
  useEffect(() => {
    untilRef.current = until;
  }, [until]);
  useEffect(() => {
    const ac = new AbortController();
    const at = untilRef.current * 1000;
    const tfMs = tfSeconds(s.interval) * 1000;
    Promise.all([
      fetchKlines<Row>(
        klinesUrl(s.symbol, s.interval, { limit: HISTORY_BEFORE, endTime: at - 1 }),
        ac.signal,
      ),
      fetchKlines<Row>(
        klinesUrl(s.symbol, s.interval, { limit: 1000, startTime: at - tfMs }),
        ac.signal,
      ),
    ])
      .then(([before, after]) => {
        const seen = new Set<number>();
        const list = [...before, ...after]
          .map(toBar)
          .filter((b) => (seen.has(b.time) ? false : (seen.add(b.time), true)))
          .sort((a, b) => a.time - b.time);
        if (list.length < 2) throw new Error("No candles for this date. Try a more recent start.");
        setBars(list);
        setEnd(after.length < 1000);
        setError("");
        setLoadedFor(`${s.symbol}|${s.interval}`);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(e instanceof Error ? e.message : "Prices couldn't load.");
      });
    return () => ac.abort();
  }, [s.symbol, s.interval, reloadKey]);

  // ---- Cross pairs: the helper's history (GBP/JPY needs USD/JPY) ----
  // Each trade's dollars use the helper rate at its candle; until that history
  // is loaded, the replay waits and orders can't be placed (never guessed).
  const helper = useHelperBars(
    s.symbol,
    s.interval,
    tf * 1000,
    bars.length ? { from: bars[0].time, to: bars[bars.length - 1].time } : undefined,
  );
  const helperRef = useRef(helper);
  useEffect(() => {
    helperRef.current = helper;
  }, [helper]);
  /** Work out money at a candle's time (UNIX seconds) with that moment's helper rate. */
  const atTime = useCallback(
    <T,>(sec: number, work: () => T): T =>
      helperRef.current.prices.size
        ? withRates(ratesAt(helperRef.current.prices, sec * 1000), work)
        : work(),
    [],
  );

  /** The same, for drawing (reads the hook's value, not the ref). */
  const priceAt = <T,>(sec: number, work: () => T): T =>
    helper.prices.size ? withRates(ratesAt(helper.prices, sec * 1000), work) : work();

  const ready = status === "ready";
  const shown = ready ? countShown(bars, until, tf) : 0;
  const last = shown ? bars[shown - 1] : undefined;
  const atEnd = ready && shown >= bars.length;
  const revealed = useMemo(() => bars.slice(0, shown), [bars, shown]);
  // The second chart's timeframe: chosen by you, or one step up from the main one.
  const interval2 = (s.interval2 ?? HIGHER[s.interval] ?? "4h") as TradeInterval;

  // Fetch the next batch before the replay runs out.
  useEffect(() => {
    if (!ready || end || moreLoading.current || bars.length - shown > 30) return;
    moreLoading.current = true;
    const lastBar = bars[bars.length - 1];
    fetchKlines<Row>(
      klinesUrl(s.symbol, s.interval, { limit: 1000, startTime: lastBar.time * 1000 + 1 }),
    )
      .then((rows) => {
        const more = rows.map(toBar).filter((b) => b.time > lastBar.time);
        if (!more.length) setEnd(true);
        else setBars((b) => [...b, ...more]);
      })
      .catch(() => setEnd(true))
      .finally(() => {
        moreLoading.current = false;
      });
  }, [ready, end, bars, shown, s.symbol, s.interval]);

  // ---- Replay: reveal candles; each one fills orders and hits stops / targets ----
  // (step is defined below; goTo uses it through stepRef.)
  const stepRef = useRef<(count?: number) => void>(() => {});
  const step = useCallback(
    (count = 1) => {
      setS((prev) => {
        const all = barsRef.current;
        const t = tfSeconds(prev.interval);
        let next = prev;
        for (let i = 0; i < count; i++) {
          const bar = all[countShown(all, next.until!, t)];
          if (!bar) break;
          // A cross pair waits here until its helper rate for this candle has loaded.
          if (!helperRef.current.covers(bar.time)) break;
          const half = halfSpread(next, bar.open, bar.time);
          const r = atTime(bar.time, () =>
            stepBar(next.symbol, next.open, bar, next.pending ?? [], half),
          );
          next = {
            ...next,
            until: bar.time + t,
            open: r.open,
            pending: r.pending,
            trades: [...next.trades, ...r.closed],
          };
          next = atTime(bar.time, () => checkFirmRules(next, bar, half));
        }
        return next;
      });
    },
    [atTime],
  );
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  /**
   * Go to any moment. Forward: the candles in between are replayed, so your
   * orders, stops and targets still trigger on the way. Back: the replay starts
   * again from there; trades still open are dropped (after you agree), the
   * closed ones stay in your scorecard.
   */
  async function goTo(target: number) {
    if (!Number.isFinite(target) || jumping) return;
    const now = Date.now() / 1000;
    const to = Math.min(target, now);
    if (to < until) {
      const open = (s.open.length || (s.pending ?? []).length) > 0;
      if (open) {
        const ok = await confirmAction({
          title: "Go back in time?",
          body: (
            <>
              The replay starts again from {fmtDate(to)}. Your open trades and waiting orders are
              removed; closed trades stay in your scorecard.
            </>
          ),
          confirmLabel: "Go back",
        });
        if (!ok) return;
      }
      setPlaying(false);
      setS((prev) => ({ ...prev, until: to, open: [], pending: [] }));
      setLoadedFor("");
      setReloadKey((k) => k + 1);
      setGoToOpen(false);
      return;
    }
    // Forward: load the candles up to there first (a page of 1,000 at a time).
    setJumping(true);
    setPlaying(false);
    try {
      let list = barsRef.current;
      for (let page = 0; page < JUMP_PAGES && list.length; page++) {
        const lastBar = list[list.length - 1];
        if (lastBar.time + tf >= to) break;
        const rows = await fetchKlines<Row>(
          klinesUrl(s.symbol, s.interval, { limit: 1000, startTime: lastBar.time * 1000 + 1 }),
        );
        const more = rows.map(toBar).filter((b) => b.time > lastBar.time);
        if (!more.length) {
          setEnd(true);
          break;
        }
        list = [...list, ...more];
      }
      barsRef.current = list;
      setBars(list);
      const count = countShown(list, to, tf) - countShown(list, until, tf);
      if (count > 0) stepRef.current(count);
      setGoToOpen(false);
    } catch {
      setError("Prices couldn't load. Try again.");
    } finally {
      setJumping(false);
    }
  }

  const running = playing && !atEnd && ready;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => step(), 1000 / speed);
    return () => clearInterval(id);
  }, [running, speed, step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select");
      if (e.key === "ArrowRight" && e.shiftKey && !typing) {
        e.preventDefault();
        step();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  function changeInterval(next: TradeInterval) {
    if (!tfSeconds(next)) return; // monthly charts: not for backtesting
    setPlaying(false);
    setS((prev) => ({ ...prev, interval: next }));
  }

  // ---- The order being set up ----
  const stats = useMemo(() => statsOf(s.trades, s.balance), [s.trades, s.balance]);
  const usedTags = useMemo(
    () => [...new Set([...s.trades, ...s.open].flatMap((t) => t.tags ?? []))],
    [s.trades, s.open],
  );
  const riskUsd = s.riskUsd ?? (stats.balance * s.riskPct) / 100;
  const now = last?.close;
  // With costs on, a market order deals at the ask (buy) or bid (sell), not the mid.
  const spreadNow = last && s.costs ? backtestSpread(s.symbol, last.close, last.time) : undefined;
  const halfNow = (spreadNow?.spread ?? 0) / 2;
  const firm = s.challenge ? presetById(s.challenge.presetId) : undefined;
  const entry =
    type === "market"
      ? now === undefined
        ? undefined
        : entryPrice(side, now, halfNow)
      : Number(entryText) || undefined;
  const stop = Number(stopText) || undefined;
  const entryProblem =
    type === "market" || !entry || now === undefined
      ? ""
      : type === "limit" && (side === "buy" ? entry >= now : entry <= now)
        ? `A ${side} limit waits for a better price: ${side === "buy" ? "below" : "above"} ${formatQuote(now)}.`
        : type === "stop" && (side === "buy" ? entry <= now : entry >= now)
          ? `A ${side} stop waits for a breakout: ${side === "buy" ? "above" : "below"} ${formatQuote(now)}.`
          : "";
  const stopOk = entry !== undefined && stop !== undefined && stopValid(side, entry, stop);
  const stopProblem =
    entry !== undefined && stop !== undefined && !stopOk
      ? `For a ${side}, the stop goes ${side === "buy" ? "below" : "above"} the entry.`
      : "";
  const target =
    !stopOk || tpMode === "none"
      ? undefined
      : tpMode === "rr"
        ? targetFor(side, entry!, stop!, s.rr || 2)
        : Number(tpText) || undefined;
  const targetProblem =
    tpMode === "price" &&
    target !== undefined &&
    entry !== undefined &&
    (target - entry) * (side === "buy" ? 1 : -1) <= 0
      ? `For a ${side}, the target goes ${side === "buy" ? "above" : "below"} the entry.`
      : "";
  const rateReady = !!last && helper.covers(last.time);
  const size =
    stopOk && last ? priceAt(last.time, () => sizeFor(s.symbol, riskUsd, entry!, stop!)) : 0;
  const locked = challengeLocked(s.challenge);
  const canPlace =
    !locked &&
    ready &&
    !!last &&
    rateReady &&
    stopOk &&
    !entryProblem &&
    !targetProblem &&
    entry !== undefined;

  function place() {
    if (!canPlace || !last || entry === undefined || stop === undefined) return;
    const commission = s.costs
      ? priceAt(last.time, () => commissionFor(firm, s.symbol, size, entry))
      : 0;
    const base = {
      id: newId(),
      side,
      stop,
      target,
      size,
      risk: riskUsd,
      commission: commission || undefined,
      note: note.trim() || undefined,
      tags: tags.length ? tags : undefined,
    };
    if (type === "market") {
      const t: BtOpen = { ...base, entry, openedAt: last.time };
      setS((p) => ({ ...p, open: [...p.open, t] }));
    } else {
      const o: BtPending = { ...base, type, price: entry, placedAt: last.time };
      setS((p) => ({ ...p, pending: [...(p.pending ?? []), o] }));
    }
    setStopText("");
    setEntryText("");
    setTpText("");
    setNote("");
    setTags([]);
  }

  /** Close all (share 1) or part (0.25, 0.5) of a trade at the last close (bid or ask with costs). */
  function closeNow(id: string, share = 1) {
    if (!last) return;
    setS((p) => {
      const t = p.open.find((x) => x.id === id);
      if (!t) return p;
      const exit = closePrice(t.side, last.close, halfSpread(p, last.close, last.time));
      if (share >= 1)
        return {
          ...p,
          open: p.open.filter((x) => x.id !== id),
          trades: [
            ...p.trades,
            atTime(last.time, () => closeTrade(p.symbol, t, exit, last.time, "manual")),
          ],
        };
      // The commission splits with the size: each part pays its own share.
      const cut = (n?: number, k = share) => (n === undefined ? undefined : n * k);
      const part = {
        ...t,
        id: newId(),
        size: t.size * share,
        risk: t.risk * share,
        commission: cut(t.commission),
      };
      const rest = {
        ...t,
        size: t.size - part.size,
        risk: t.risk - part.risk,
        commission: cut(t.commission, 1 - share),
      };
      return {
        ...p,
        open: p.open.map((x) => (x.id === id ? rest : x)),
        trades: [
          ...p.trades,
          atTime(last.time, () => closeTrade(p.symbol, part, exit, last.time, "manual")),
        ],
      };
    });
  }

  function breakEven(id: string) {
    setS((p) => ({ ...p, open: p.open.map((x) => (x.id === id ? { ...x, stop: x.entry } : x)) }));
  }

  function moveOpen(id: string, key: "stop" | "target", price: number) {
    setS((p) => ({
      ...p,
      open: p.open.map((x) => (x.id === id ? { ...x, [key]: round(price) } : x)),
    }));
  }

  function onPlace(kind: PlaceKind, price: number) {
    setPlaceMode(null);
    if (kind === "sl") setStopText(String(round(price)));
    else if (kind === "tp") {
      setTpMode("price");
      setTpText(String(round(price)));
    } else if (now !== undefined) {
      // Clicking an entry makes it a waiting order: a limit if it's a better
      // price than now, a stop if it's a breakout.
      const better = side === "buy" ? price < now : price > now;
      setType(better ? "limit" : "stop");
      setEntryText(String(round(price)));
    }
  }

  // ---- What the chart shows: the ticket's levels, open trades, waiting orders, arrows ----
  const lines: ChartLine[] = [];
  if (type !== "market" && entry && !entryProblem)
    lines.push({
      id: "t-entry",
      price: entry,
      kind: "entry",
      style: "ticket",
      title: `${side === "buy" ? "Buy" : "Sell"} ${type}`,
      onMove: (p) => setEntryText(String(round(p))),
    });
  if (stop)
    lines.push({
      id: "t-sl",
      price: stop,
      kind: "sl",
      style: "ticket",
      title: "Stop",
      onMove: (p) => setStopText(String(round(p))),
    });
  if (target && !targetProblem)
    lines.push({
      id: "t-tp",
      price: target,
      kind: "tp",
      style: "ticket",
      title: "Target",
      onMove: (p) => {
        setTpMode("price");
        setTpText(String(round(p)));
      },
    });
  for (const t of s.open) {
    lines.push({
      id: `${t.id}-e`,
      price: t.entry,
      kind: "entry",
      style: "position",
      title: t.side === "buy" ? "Buy" : "Sell",
    });
    lines.push({
      id: `${t.id}-s`,
      price: t.stop,
      kind: "sl",
      style: "position",
      title: "SL",
      onMove: (p) => moveOpen(t.id, "stop", p),
    });
    if (t.target)
      lines.push({
        id: `${t.id}-t`,
        price: t.target,
        kind: "tp",
        style: "position",
        title: "TP",
        onMove: (p) => moveOpen(t.id, "target", p),
      });
  }
  for (const o of s.pending ?? [])
    lines.push({
      id: `${o.id}-p`,
      price: o.price,
      kind: "entry",
      style: "position",
      title: `${o.side === "buy" ? "Buy" : "Sell"} ${o.type}`,
      priority: 1,
    });
  const markers: ChartMarker[] = [];
  // Big news events already in the past of the replay (never the hidden future).
  const firstBar = ready ? bars[0]?.time : undefined;
  const events = useMemo(
    () =>
      firstBar !== undefined ? pastEvents(firstBar * 1000, until * 1000 + 45 * 86_400_000) : [],
    [firstBar, until],
  );
  const seenEvents = events.filter((e) => e.at < until * 1000);
  const nextEvent = events.find((e) => e.at >= until * 1000);
  if (showEvents)
    for (const e of seenEvents)
      markers.push({
        id: e.id,
        time: e.at,
        kind: "event",
        side: "buy",
        tone: "neutral",
        text: e.label,
      });
  for (const t of [...s.trades, ...s.open])
    markers.push({
      id: `${t.id}-in`,
      time: t.openedAt * 1000,
      kind: "entry",
      side: t.side,
      tone: "neutral",
      text: t.side === "buy" ? "Buy" : "Sell",
    });
  for (const t of s.trades)
    markers.push({
      id: `${t.id}-out`,
      time: t.closedAt * 1000,
      kind: "exit",
      side: t.side,
      tone: t.pnl >= 0 ? "profit" : "loss",
      text: `${t.r >= 0 ? "+" : ""}${t.r.toFixed(1)}R`,
    });

  const field =
    "border-border bg-surface focus:border-brand h-9 w-full rounded-lg border px-2.5 tabular-nums outline-none";

  return (
    <div className="space-y-4">
      {/* Header: folded into one slim line in compact mode */}
      {compact ? (
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={onExit}
            aria-label="All backtests"
            title="All backtests"
            className="border-border hover:bg-foreground/[0.04] grid size-8 shrink-0 place-items-center rounded-lg border"
          >
            <ArrowLeft className="size-4" />
          </button>
          <p className="min-w-0 truncate">
            <span className="font-semibold">{s.name}</span>
            <span className="text-muted"> · {name}</span>
          </p>
          <button
            type="button"
            onClick={() => onCompactChange?.(false)}
            className="text-muted hover:text-foreground ml-auto flex shrink-0 items-center gap-1.5 text-xs font-medium"
          >
            <ChevronsDown className="size-4" /> Show header
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="border-border hover:bg-foreground/[0.04] flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
            >
              <ArrowLeft className="size-4" /> All backtests
            </button>
            <div className="min-w-0">
              <p className="truncate font-semibold">{s.name}</p>
              <p className="text-muted text-sm">
                {name} · starting balance{" "}
                <BalanceEdit
                  value={s.balance}
                  onChange={(balance) => setS((p) => ({ ...p, balance }))}
                />{" "}
                · saved automatically
              </p>
            </div>
          </div>
          {!showHelp && (
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="text-muted hover:text-foreground flex items-center gap-1.5 text-sm"
            >
              <CircleHelp className="size-4" /> How does this work?
            </button>
          )}
          <button
            type="button"
            onClick={() => onCompactChange?.(true)}
            title="Fold the top of the page away for a bigger view of the chart"
            className="text-muted hover:text-foreground flex items-center gap-1.5 text-sm"
          >
            <ChevronsUp className="size-4" /> Hide header
          </button>
        </div>
      )}

      {showHelp && !compact && (
        <section className="bg-brand/[0.07] relative rounded-2xl p-4">
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            aria-label="Hide the explanation"
            className="text-muted hover:text-foreground absolute top-3 right-3 grid size-7 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
          <p className="font-semibold">How backtesting works</p>
          <p className="text-muted mt-0.5 max-w-3xl text-sm">
            The chart has gone back in time to {fmtDate(s.startAt / 1000)}. Everything after that is
            hidden, exactly like it was for a trader back then. You trade it as if it were live,
            then reveal what happened next. Nothing here touches your paper account.
          </p>
          <ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            {[
              [
                "Read the chart",
                "Use the same timeframes, drawing tools and indicators as the Trade screen. Look for your setup.",
              ],
              [
                "Place a practice trade",
                "Pick Buy or Sell on the right and set a stop loss (type it, or press SL above the chart and click a price). The size is worked out for you.",
              ],
              [
                "Reveal the next candles",
                "Press Next candle (or Play). Each new candle checks your stop and target. Your results build up in the scorecard below.",
              ],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-2.5">
                <span className="bg-brand grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-white">
                  {i + 1}
                </span>
                <span>
                  <span className="font-medium">{title}</span>
                  <span className="text-muted block leading-snug">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div
        className={cn(
          "grid gap-4",
          orderOpen
            ? "md:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px]"
            : "md:grid-cols-[minmax(0,1fr)_44px]",
        )}
      >
        {/* Chart + replay bar */}
        <section className="border-border bg-surface flex min-w-0 flex-col overflow-hidden rounded-2xl border">
          <div
            className={cn(
              "relative grid min-h-[560px] flex-1",
              split &&
                "divide-border grid-rows-[420px_420px] divide-y 2xl:grid-cols-2 2xl:grid-rows-[minmax(560px,1fr)] 2xl:divide-x 2xl:divide-y-0",
            )}
          >
            <div className="relative flex min-w-0 flex-col">
              <TradeChart
                symbol={s.symbol}
                displayName={name}
                interval={s.interval as TradeInterval}
                onIntervalChange={changeInterval}
                backtest={{ bars: ready ? bars : [], shown }}
                lines={lines}
                markers={markers}
                placeMode={placeMode}
                onPlaceModeChange={setPlaceMode}
                onPlace={onPlace}
                riskAmount={riskUsd}
                focusRange={focus}
              />
            </div>
            {split && ready && (
              <div className="relative flex min-w-0 flex-col">
                <CompanionChart
                  symbol={s.symbol}
                  displayName={name}
                  interval={interval2}
                  onIntervalChange={(i) => setS((p) => ({ ...p, interval2: i }))}
                  until={until}
                  revealed={revealed}
                  lines={lines}
                  markers={markers}
                />
              </div>
            )}
            {status !== "ready" && (
              <div className="bg-surface/80 text-muted absolute inset-0 z-30 grid place-items-center p-6 text-center text-sm">
                {status === "loading" ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" /> Loading past candles…
                  </span>
                ) : (
                  error
                )}
              </div>
            )}
          </div>
          <div className="border-border flex flex-wrap items-center gap-2 border-t p-3">
            <button
              type="button"
              onClick={() => setPlaying(!running)}
              disabled={!ready || atEnd}
              title="Reveal candles one after another, at the speed on the right"
              className="bg-brand flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              {running ? <Pause className="size-4" /> : <Play className="size-4" />}
              {running ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => step()}
              disabled={!ready || atEnd}
              title="Reveal one more candle (Shift + right arrow)"
              className="border-border hover:bg-foreground/[0.04] flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-40"
            >
              <StepForward className="size-4" /> Next candle
            </button>
            <button
              type="button"
              onClick={() => step(10)}
              disabled={!ready || atEnd}
              title="Reveal 10 candles at once. Your stops, targets and orders are still checked on every one."
              className="border-border hover:bg-foreground/[0.04] flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-40"
            >
              <FastForward className="size-4" /> Skip 10
            </button>
            <div className="flex items-center gap-1.5">
              <span className="text-muted text-xs">Speed</span>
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
                      speed === x ? "bg-surface text-foreground" : "text-muted",
                    )}
                  >
                    {x}x
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSplit(!split)}
              aria-pressed={split}
              title="Add a second chart on another timeframe, locked to the same moment"
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium",
                split ? "border-brand bg-brand/10" : "border-border text-muted",
              )}
            >
              <Columns2 className="size-4" /> Two charts
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setGoToOpen((o) => !o);
                  setGoToText(toInputValue(until));
                }}
                aria-expanded={goToOpen}
                disabled={!ready}
                title="Go to any date and time: forward replays the candles in between, back starts again from there"
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium disabled:opacity-40",
                  goToOpen
                    ? "border-brand bg-brand/10"
                    : "border-border hover:bg-foreground/[0.04]",
                )}
              >
                <CalendarClock className="size-4" /> Go to date
              </button>
              {goToOpen && (
                <div className="border-border bg-surface absolute bottom-full left-0 z-30 mb-2 w-72 rounded-lg border p-3 shadow-lg">
                  <p className="text-[12.5px] font-semibold">Go to a date</p>
                  <p className="text-muted mt-0.5 text-[11.5px] leading-snug">
                    Forward replays every candle on the way, so your stops and targets still work.
                    Back starts the replay again from there.
                  </p>
                  <input
                    type="datetime-local"
                    value={goToText}
                    onChange={(e) => setGoToText(e.target.value)}
                    aria-label="Date and time to go to"
                    className="border-border bg-surface focus:border-brand mt-2 h-8 w-full rounded-md border px-2 text-[12.5px] outline-none"
                  />
                  <div className="mt-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void goTo(new Date(goToText).getTime() / 1000)}
                      disabled={!goToText || jumping}
                      className="bg-brand flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-40"
                    >
                      {jumping && <Loader2 className="size-3.5 animate-spin" />}
                      Go
                    </button>
                    <button
                      type="button"
                      onClick={() => void goTo(Date.now() / 1000)}
                      disabled={jumping}
                      title="Replay every candle up to today"
                      className="border-border hover:bg-foreground/[0.04] h-8 rounded-md border px-3 text-xs font-medium disabled:opacity-40"
                    >
                      Up to today
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEventsOpen(!eventsOpen)}
              aria-expanded={eventsOpen}
              title="Big US news (Fed rate decisions, jobs reports) in this replay"
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium",
                eventsOpen
                  ? "border-brand bg-brand/10"
                  : "border-border hover:bg-foreground/[0.04]",
              )}
            >
              <CalendarClock className="size-4" /> News events
              {seenEvents.length > 0 && (
                <span className="bg-brand rounded px-1 text-[10px] font-semibold text-white tabular-nums">
                  {seenEvents.length}
                </span>
              )}
            </button>
            <p className="text-muted ml-auto text-right text-xs leading-snug">
              {last ? (
                <>
                  Replaying{" "}
                  <span className="text-foreground font-medium">{fmtDate(last.time)}</span>
                  <br />
                  {atEnd && end
                    ? "You've reached today: nothing more to replay."
                    : "Everything after this is hidden."}
                  {showEvents && nextEvent && nextEvent.at - until * 1000 <= 86_400_000 && (
                    <span className="text-brand-ink mt-0.5 block font-medium">
                      {nextEvent.title} in {fmtIn(nextEvent.at - until * 1000)}: expect big moves.
                    </span>
                  )}
                </>
              ) : null}
            </p>
          </div>
          {eventsOpen && (
            <div className="border-border border-t p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">News events</p>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={showEvents}
                  onClick={() => setShowEvents(!showEvents)}
                  className="text-muted hover:text-foreground flex items-center gap-2 text-xs"
                >
                  <span
                    className={cn(
                      "grid size-4 place-items-center rounded border",
                      showEvents ? "border-brand bg-brand" : "border-border",
                    )}
                  >
                    {showEvents && <Check className="size-3 text-white" strokeWidth={3} />}
                  </span>
                  Mark them on the chart
                </button>
              </div>
              <p className="text-muted mt-1 max-w-2xl text-xs leading-relaxed">
                Moments when big US news came out. Prices often jump hard in the minutes after, so
                traders either stay out or plan for it. On the chart they look like this:{" "}
                <span className="text-foreground inline-flex items-center gap-1 font-medium whitespace-nowrap">
                  <span className="bg-brand inline-block size-2.5 rounded-[2px]" /> Fed
                </span>{" "}
                = interest rate decision,{" "}
                <span className="text-foreground inline-flex items-center gap-1 font-medium whitespace-nowrap">
                  <span className="bg-brand inline-block size-2.5 rounded-[2px]" /> Jobs
                </span>{" "}
                = US jobs report.
              </p>
              {nextEvent && (
                <div className="bg-brand/[0.07] mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5">
                  <div className="text-xs">
                    <p className="text-foreground font-medium">Coming up: {nextEvent.title}</p>
                    <p className="text-muted mt-0.5">
                      {fmtDate(nextEvent.at / 1000)} · {fmtIn(nextEvent.at - until * 1000)} of
                      replay away. News dates are known in advance, so this isn&apos;t peeking.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready || atEnd}
                    onClick={() => {
                      // Reveal up to 3 candles before it; stops and orders are checked on the way.
                      const target = nextEvent.at / 1000 - 3 * tf;
                      const n = countShown(bars, target, tf) - shown;
                      if (n > 0) {
                        setPlaying(false);
                        step(n);
                      }
                    }}
                    className="bg-brand h-8 shrink-0 rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Replay to just before it
                  </button>
                </div>
              )}
              {seenEvents.length === 0 ? (
                <p className="text-muted mt-2 text-xs">
                  None has happened yet in this replay. When one does, it shows up here (click it to
                  jump there) and as an amber square on its candle.
                </p>
              ) : (
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {[...seenEvents]
                    .reverse()
                    .slice(0, 8)
                    .map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setFocus({
                              key: `${e.id}-${Date.now()}`,
                              from: e.at - tf * 1000 * 20,
                              to: e.at + tf * 1000 * 20,
                            })
                          }
                          className="border-border hover:bg-foreground/[0.04] w-full rounded-lg border px-2.5 py-1.5 text-left"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-medium">{e.title}</span>
                            <span className="text-muted shrink-0 text-xs">
                              {fmtDate(e.at / 1000)}
                            </span>
                          </span>
                          <span className="text-muted block text-xs leading-snug">{e.explain}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* Order panel (like the Trade screen's); folds away for a wider chart */}
        {orderOpen ? (
          <section className="border-border bg-surface flex h-fit flex-col gap-3 rounded-2xl border p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="mr-auto font-semibold">Practice order</h2>
              <button
                type="button"
                onClick={() => setOrderOpen(false)}
                title="Fold the order panel away for a wider chart"
                aria-label="Hide the order panel"
                className="text-muted hover:text-foreground hover:bg-foreground/[0.05] grid size-7 place-items-center rounded-md"
              >
                <PanelRightClose className="size-4" />
              </button>
              <InfoTip title="Practice orders">
                Orders here never touch your paper account. Size is set from your stop: if the stop
                is hit you lose exactly your risk. If one candle reaches both your stop and your
                target, Jaguar counts the stop, because nobody can tell which came first inside a
                candle.
              </InfoTip>
            </div>
            {/* Sell / Buy, like the Trade screen */}
            <div className="grid grid-cols-2 gap-2">
              {(["sell", "buy"] as const).map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => {
                    if (x === side) return;
                    // A stop or target for the other side would be on the wrong side now.
                    setSide(x);
                    setStopText("");
                    setTpText("");
                    setEntryText("");
                  }}
                  aria-pressed={side === x}
                  className={cn(
                    "rounded-lg border-2 py-2 text-center transition-colors",
                    side === x
                      ? x === "buy"
                        ? "border-profit bg-profit text-white"
                        : "border-loss bg-loss text-white"
                      : "border-border hover:bg-foreground/[0.04]",
                  )}
                >
                  <span className="block text-sm font-semibold">
                    {x === "buy" ? "Buy" : "Sell"}
                  </span>
                  <span
                    className={cn(
                      "block text-xs tabular-nums",
                      side === x ? "text-white/85" : "text-muted",
                    )}
                  >
                    {now !== undefined ? formatQuote(now) : "-"}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-muted -mt-1 text-xs leading-snug">
              {side === "buy"
                ? "Buy if you think price will go up."
                : "Sell if you think price will go down."}
            </p>

            <div className="bg-surface-raised grid grid-cols-3 rounded-lg p-0.5">
              {(["market", "limit", "stop"] as const).map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setType(x)}
                  aria-pressed={type === x}
                  className={cn(
                    "rounded-md py-1.5 text-xs font-medium capitalize",
                    type === x ? "bg-surface text-foreground" : "text-muted",
                  )}
                >
                  {x}
                </button>
              ))}
            </div>
            <p className="text-muted -mt-1 text-xs leading-snug">
              {type === "market"
                ? "Enter now, at the last candle's close."
                : type === "limit"
                  ? `Wait for a better price: ${side === "buy" ? "below" : "above"} the current one.`
                  : `Wait for a breakout: ${side === "buy" ? "above" : "below"} the current price.`}
            </p>

            {type !== "market" && (
              <label className="block text-sm">
                <span className="text-muted">Entry price</span>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={entryText}
                  onChange={(e) => setEntryText(e.target.value)}
                  placeholder="Type it, or press Entry"
                  className={cn(field, "mt-1")}
                />
                {entryProblem && (
                  <span className="text-loss mt-1 block text-xs">{entryProblem}</span>
                )}
              </label>
            )}

            <label className="block text-sm">
              <span className="text-muted flex items-center gap-1">
                Stop loss
                <InfoTip title="Stop loss">
                  The price where you admit the idea was wrong and get out. Every practice trade
                  needs one, just like on the Trade screen. Tip: press SL above the chart, then
                  click the chart where it goes. You can drag the line afterwards.
                </InfoTip>
              </span>
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={stopText}
                onChange={(e) => setStopText(e.target.value)}
                placeholder="Type it, or press SL"
                className={cn(field, "mt-1")}
              />
              {stopProblem && <span className="text-loss mt-1 block text-xs">{stopProblem}</span>}
            </label>

            <div className="text-sm">
              <span className="text-muted flex items-center gap-1">
                Take profit
                <InfoTip title="Take profit">
                  Where you bank the win. 1 : 2 means aiming to win twice what you risk. Choose a
                  ratio, a price of your own (or press TP above the chart), or none and close it
                  yourself.
                </InfoTip>
              </span>
              <div className="mt-1 grid grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] gap-1.5">
                {RRS.map((rr) => (
                  <button
                    key={rr}
                    type="button"
                    onClick={() => {
                      setTpMode("rr");
                      setS((p) => ({ ...p, rr }));
                    }}
                    aria-pressed={tpMode === "rr" && s.rr === rr}
                    className={cn(
                      "rounded-md border px-2 py-1 text-xs",
                      tpMode === "rr" && s.rr === rr
                        ? "border-brand bg-brand/10 font-semibold"
                        : "border-border hover:bg-foreground/[0.04]",
                    )}
                  >
                    1 : {rr}
                  </button>
                ))}
                {(["price", "none"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTpMode(m)}
                    aria-pressed={tpMode === m}
                    className={cn(
                      "rounded-md border px-2 py-1 text-xs",
                      tpMode === m
                        ? "border-brand bg-brand/10 font-semibold"
                        : "border-border hover:bg-foreground/[0.04]",
                    )}
                  >
                    {m === "price" ? "My price" : "None"}
                  </button>
                ))}
              </div>
              {tpMode === "price" && (
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={tpText}
                  onChange={(e) => setTpText(e.target.value)}
                  placeholder="Type it, or press TP"
                  className={cn(field, "mt-1.5")}
                />
              )}
              {targetProblem && (
                <span className="text-loss mt-1 block text-xs">{targetProblem}</span>
              )}
            </div>

            <label className="block text-sm">
              <span className="text-muted flex items-center gap-1">
                Risk per trade
                <InfoTip title="Risk per trade">
                  What you lose if the stop is hit: a % of the balance (it grows and shrinks with
                  your results) or a fixed dollar amount. Most traders keep it at 0.5% to 2%.
                </InfoTip>
              </span>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={s.riskUsd ?? s.riskPct}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!(v > 0)) return;
                    setS((p) =>
                      p.riskUsd !== undefined
                        ? { ...p, riskUsd: v }
                        : { ...p, riskPct: Math.min(100, v) },
                    );
                  }}
                  className={cn(field, "w-24")}
                  aria-label="Risk per trade"
                />
                <div
                  className="bg-surface-raised flex rounded-lg p-0.5"
                  role="group"
                  aria-label="Risk as"
                >
                  {(["pct", "usd"] as const).map((m) => {
                    const on = m === "usd" ? s.riskUsd !== undefined : s.riskUsd === undefined;
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setS((p) =>
                            m === "usd"
                              ? { ...p, riskUsd: p.riskUsd ?? Math.round(riskUsd * 100) / 100 }
                              : { ...p, riskUsd: undefined },
                          )
                        }
                        className={cn(
                          "rounded-md px-2 py-1 text-xs font-medium",
                          on ? "bg-surface text-foreground" : "text-muted",
                        )}
                      >
                        {m === "pct" ? "%" : "$"}
                      </button>
                    );
                  })}
                </div>
                <span className="text-muted tabular-nums">= {formatMoney(riskUsd)}</span>
              </div>
            </label>

            <label className="block text-sm">
              <span className="text-muted">Why this trade? (optional)</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Bounce off support"
                className={cn(field, "mt-1")}
              />
            </label>

            <div className="text-sm">
              <button
                type="button"
                onClick={() => setTagsOpen(!tagsOpen)}
                aria-expanded={tagsOpen}
                className="text-muted hover:text-foreground flex items-center gap-1.5"
              >
                <Tag className="size-3.5" /> Tags (optional){tags.length > 0 && `: ${tags.length}`}
              </button>
              {tags.length > 0 && !tagsOpen && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {tags.map((t) => (
                    <TagChip
                      key={t}
                      tag={t}
                      onRemove={() => setTags(tags.filter((x) => x !== t))}
                    />
                  ))}
                </div>
              )}
              {tagsOpen && (
                <div className="mt-2">
                  <TagPicker value={tags} onChange={setTags} extra={usedTags} />
                </div>
              )}
            </div>

            <dl className="border-border space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Entry</dt>
                <dd className="tabular-nums">{entry !== undefined ? formatQuote(entry) : "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Target</dt>
                <dd className="tabular-nums">{target !== undefined ? formatQuote(target) : "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Size</dt>
                <dd className="tabular-nums">{stopOk ? round(size) : "-"}</dd>
              </div>
              {spreadNow && (
                <div className="flex justify-between">
                  <dt className="text-muted">Spread</dt>
                  <dd className="tabular-nums">
                    {spreadWords(s.symbol, spreadNow.spread)}
                    {spreadNow.widening.factor > 1 && ` (${spreadNow.widening.factor}× wider)`}
                  </dd>
                </div>
              )}
              {s.costs && firm && stopOk && last && entry !== undefined && (
                <div className="flex justify-between">
                  <dt className="text-muted">Commission</dt>
                  <dd className="tabular-nums">
                    {formatMoney(
                      priceAt(last.time, () => commissionFor(firm, s.symbol, size, entry)),
                    )}
                  </dd>
                </div>
              )}
            </dl>
            {spreadNow && "why" in spreadNow.widening && (
              <p className="text-muted mt-2 text-xs" role="status">
                {spreadNow.widening.why === "news"
                  ? `${spreadNow.widening.event.title}: the spread is wider for a few minutes, like at a real broker. Many traders wait it out.`
                  : "The 5pm New York rollover: the spread is wider for a few minutes, at every broker."}
              </p>
            )}
            <button
              type="button"
              onClick={place}
              disabled={!canPlace}
              className={cn(
                "h-10 w-full rounded-lg text-sm font-semibold text-white disabled:opacity-40",
                side === "buy" ? "bg-profit" : "bg-loss",
              )}
            >
              {locked
                ? "The challenge is over"
                : !stop
                  ? "Set a stop loss first"
                  : type === "market"
                    ? `${side === "buy" ? "Buy" : "Sell"} now`
                    : `Place ${side} ${type}`}
            </button>
            {helperOf(s.symbol) && last && !rateReady && (
              <p className="text-muted mt-2 text-xs" role="status">
                {helper.failed
                  ? `The ${marketInfo(helperOf(s.symbol)!)?.displayName} rate couldn't load, so ${name} can't be priced in dollars here. Try another date.`
                  : `Loading the ${marketInfo(helperOf(s.symbol)!)?.displayName} rate that turns ${name} into dollars…`}
              </p>
            )}
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setOrderOpen(true)}
            title="Show the order panel"
            aria-label="Show the order panel"
            className="border-border bg-surface hover:bg-foreground/[0.03] text-muted hover:text-foreground flex flex-col items-center gap-3 rounded-2xl border py-4 text-xs font-medium max-md:flex-row max-md:justify-center max-md:py-3"
          >
            <PanelRightOpen className="size-4" />
            <span className="md:[writing-mode:vertical-rl]">Practice order</span>
          </button>
        )}
      </div>

      {s.challenge && (
        <ChallengeCard
          session={s}
          bar={last}
          priceAt={priceAt}
          onFree={() =>
            setS((p) => (p.challenge ? { ...p, challenge: { ...p.challenge, free: true } } : p))
          }
        />
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <OpenTrades
          session={s}
          lastClose={last?.close}
          half={halfNow}
          lastTime={last?.time}
          priceAt={priceAt}
          onClose={closeNow}
          onBreakEven={breakEven}
          onCancel={(id) =>
            setS((p) => ({ ...p, pending: (p.pending ?? []).filter((o) => o.id !== id) }))
          }
        />
        <Scorecard
          session={s}
          stats={stats}
          usedTags={usedTags}
          onTags={(id, next) =>
            setS((p) => ({
              ...p,
              trades: p.trades.map((t) => (t.id === id ? { ...t, tags: next } : t)),
            }))
          }
        />
      </div>
      <MonteCarloCard session={s} balance={stats.balance} />
    </div>
  );
}

/** Half the spread at a candle, or 0 when this backtest has no costs. */
function halfSpread(s: Session, mid: number, atSec: number): number {
  return s.costs ? backtestSpread(s.symbol, mid, atSec).spread / 2 : 0;
}

/**
 * After a candle: check the firm's rules when this backtest practises a
 * challenge. The moment it's decided the account locks like the firm's: a
 * failed challenge closes what's open at the candle's close, and waiting
 * orders are cancelled either way.
 */
function checkFirmRules(s: Session, bar: BacktestBar, half = 0): Session {
  const c = s.challenge;
  if (!c || c.free || c.result) return s;
  const preset = presetById(c.presetId);
  if (!preset) return s;
  const { challenge } = challengeAfterBar(c, preset, {
    symbol: s.symbol,
    startingBalance: s.balance,
    bar,
    open: s.open,
    trades: s.trades,
    half,
  });
  if (!challenge.result) return { ...s, challenge };
  const closedNow =
    challenge.result.status === "failed"
      ? s.open.map((t) =>
          closeTrade(s.symbol, t, closePrice(t.side, bar.close, half), bar.time, "manual"),
        )
      : [];
  return {
    ...s,
    challenge,
    open: challenge.result.status === "failed" ? [] : s.open,
    pending: [],
    trades: [...s.trades, ...closedNow],
  };
}

/**
 * The firm's objectives for this backtest, like its metrics page: profit
 * target, trading days, daily and max loss, each with what's used and left.
 */
function ChallengeCard({
  session: s,
  bar,
  priceAt,
  onFree,
}: {
  session: Session;
  bar?: BacktestBar;
  priceAt: <T>(sec: number, work: () => T) => T;
  onFree: () => void;
}) {
  const c = s.challenge as BtChallenge;
  const preset = presetById(c.presetId);
  if (!preset) return null;
  const check = bar
    ? priceAt(bar.time, () =>
        challengeAfterBar(c.result ? { ...c, result: undefined } : c, preset, {
          symbol: s.symbol,
          startingBalance: s.balance,
          bar,
          open: s.open,
          trades: s.trades,
        }),
      ).check
    : undefined;
  const status = (g: { status: string }) =>
    g.status === "passed" ? "Passed" : g.status === "failed" ? "Failed" : "In progress";
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {preset.firmName} {preset.name}
          {preset.steps === 2 ? ` · Phase ${c.phase}` : ""}
        </h2>
        <span className="text-muted text-xs">
          The firm&apos;s own rules, checked on every candle. Practice is free here; a real
          challenge&apos;s fee is paid to the firm, not to Jaguar.
        </span>
      </div>
      {c.result && (
        <div className="border-border mt-3 rounded-lg border px-3 py-2.5 text-sm">
          <p
            className={cn(
              "font-semibold",
              c.result.status === "passed" ? "text-profit" : "text-loss",
            )}
          >
            {challengeResultLine(c.result, preset)}
          </p>
          <p className="text-muted mt-0.5 text-xs">
            Decided on the candle of {fmtDate(c.result.at)}.{" "}
            {c.free
              ? "You're carrying on without the rules; the result stays on record."
              : "The account is locked, as the firm would lock it. Start a new backtest for another try, or carry on practising without the rules."}
          </p>
          {!c.free && (
            <button
              type="button"
              onClick={onFree}
              className="border-border hover:bg-foreground/5 mt-2 h-8 rounded-md border px-3 text-xs font-medium"
            >
              Keep practising without the rules
            </button>
          )}
        </div>
      )}
      {check ? (
        <ul className="border-border bg-border mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4">
          {check.goals.map((g) => (
            <li key={g.id} className="bg-surface p-3">
              <p className="text-muted text-xs">{g.label}</p>
              <p className="mt-1 text-sm font-semibold tabular-nums">
                {g.id === "days"
                  ? `${g.used} / ${g.limit} days`
                  : g.id === "consistency"
                    ? `${g.used}% / ${g.limit}%`
                    : `${money(g.used)} / ${money(g.limit)}`}
              </p>
              <p
                className={cn(
                  "text-xs",
                  g.status === "failed"
                    ? "text-loss"
                    : g.status === "passed"
                      ? "text-profit"
                      : "text-muted",
                )}
              >
                {status(g)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted mt-3 text-sm">Start the replay to see the objectives.</p>
      )}
      {check && !c.result && (
        <p className="text-muted mt-2 text-xs">
          Equity counts open trades at each candle&apos;s worst price for them, because we
          can&apos;t see inside a candle. Room left today:{" "}
          <span className="tabular text-foreground">{money(check.dailyLeft)}</span>; in total:{" "}
          <span className="tabular text-foreground">{money(check.maxLeft)}</span>.
        </p>
      )}
    </section>
  );
}

function OpenTrades({
  session: s,
  lastClose,
  lastTime,
  half = 0,
  priceAt,
  onClose,
  onBreakEven,
  onCancel,
}: {
  session: Session;
  lastClose?: number;
  lastTime?: number;
  /** Half the spread now (0 without costs): open trades are valued at the bid or ask. */
  half?: number;
  /** Money at a candle's time, with a cross pair's helper rate then. */
  priceAt: <T>(sec: number, work: () => T) => T;
  onClose: (id: string, share?: number) => void;
  onBreakEven: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const pending = s.pending ?? [];
  const btn = "border-border hover:bg-foreground/[0.04] rounded-md border px-2 py-1 text-xs";
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-center gap-1">
        <h2 className="font-semibold">Open trades and orders</h2>
        <InfoTip title="Managing a trade">
          Break even moves your stop to your entry, so the worst case is no loss. Close ¼ or half
          banks part of the profit and lets the rest run. You can also drag the SL and TP lines on
          the chart.
        </InfoTip>
      </div>
      {s.open.length === 0 && pending.length === 0 ? (
        <p className="text-muted mt-2 text-sm">
          Nothing open. Place a practice order on the right, then reveal candles.
        </p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {s.open.map((t) => {
            const now =
              lastClose !== undefined && lastTime !== undefined
                ? priceAt(lastTime, () =>
                    closeTrade(
                      s.symbol,
                      t,
                      closePrice(t.side, lastClose, half),
                      lastTime,
                      "manual",
                    ),
                  )
                : undefined;
            const atBe = t.stop === t.entry;
            return (
              <li key={t.id} className="border-border rounded-lg border p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <span
                      className={cn("font-medium", t.side === "buy" ? "text-profit" : "text-loss")}
                    >
                      {t.side === "buy" ? "Buy" : "Sell"}
                    </span>{" "}
                    <span className="text-muted tabular-nums">at {formatQuote(t.entry)}</span>
                  </span>
                  {now && (
                    <span className={cn("tabular-nums", pnlClass(now.pnl))}>
                      {signed(now.pnl)}{" "}
                      <span className="text-xs">
                        ({now.r >= 0 ? "+" : ""}
                        {now.r.toFixed(2)}R)
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-muted mt-0.5 text-xs tabular-nums">
                  Stop {formatQuote(t.stop)}
                  {atBe && " (break even)"} · Target{" "}
                  {t.target !== undefined ? formatQuote(t.target) : "none"}
                  {t.note && <> · {t.note}</>}
                </p>
                {t.tags && t.tags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {t.tags.map((x) => (
                      <TagChip key={x} tag={x} />
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBreakEven(t.id)}
                    disabled={atBe || !now || now.pnl <= 0}
                    title={
                      now && now.pnl > 0
                        ? "Move the stop to your entry"
                        : "Available once the trade is in profit"
                    }
                    className={cn(btn, "disabled:opacity-40")}
                  >
                    Break even
                  </button>
                  {[
                    [0.25, "Close ¼"],
                    [0.5, "Close half"],
                  ].map(([share, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => onClose(t.id, share as number)}
                      title={`Close ${(share as number) * 100}% at the last candle's close and let the rest run`}
                      className={btn}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onClose(t.id)}
                    title="Close at the last candle's close"
                    className={btn}
                  >
                    Close
                  </button>
                </div>
              </li>
            );
          })}
          {pending.map((o) => (
            <li
              key={o.id}
              className="border-border flex items-center justify-between gap-2 rounded-lg border border-dashed p-2.5"
            >
              <span>
                <span className="font-medium capitalize">
                  {o.side} {o.type}
                </span>{" "}
                <span className="text-muted tabular-nums">waiting for {formatQuote(o.price)}</span>
              </span>
              <button type="button" onClick={() => onCancel(o.id)} className={btn}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Scorecard({
  session: s,
  stats,
  usedTags,
  onTags,
}: {
  session: Session;
  stats: ReturnType<typeof statsOf>;
  usedTags: string[];
  onTags: (id: string, tags: string[]) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const byTag = tagStats(s.trades);
  const bySession = sessionStats(s.trades);
  const items: [string, string, string?, string?][] = [
    ["Balance", formatMoney(stats.balance)],
    ["Net result", signed(stats.netPnl), pnlClass(stats.netPnl)],
    ["Trades", String(stats.trades)],
    [
      "Win rate",
      stats.winRate === undefined ? "-" : `${Math.round(stats.winRate)}%`,
      "",
      "The share of trades that made money. A strategy can win less than half its trades and still make money if wins are bigger than losses.",
    ],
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
      "The largest fall from a high point of the balance. It shows how painful the strategy's bad patches are.",
    ],
    [
      "Losses in a row",
      String(stats.longestLosingRun),
      "",
      "The longest losing streak. Expect at least this many in a row when you trade it for real.",
    ],
  ];
  const recent = [...s.trades].sort((a, b) => b.closedAt - a.closedAt);
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-semibold">Scorecard</h2>
        <span className="text-muted text-xs">
          {stats.trades < 30
            ? `${stats.trades} of 30 trades: a strategy's numbers start to mean something around 30`
            : `${stats.trades} trades: enough to trust the numbers`}
        </span>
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
      {byTag.length > 0 && (
        <div className="mt-4">
          <p className="flex items-center gap-1 text-sm font-medium">
            By tag
            <InfoTip title="Results by tag">
              How each setup did, and what each mistake cost, in R (units of what you risked). Look
              for the setups worth keeping and the mistakes worth fixing.
            </InfoTip>
          </p>
          <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
            {byTag.map((g) => (
              <li
                key={g.tag}
                className="border-border flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
              >
                <TagChip tag={g.tag} />
                <span className="text-muted text-xs tabular-nums">
                  {g.trades} trade{g.trades === 1 ? "" : "s"} · {Math.round(g.winRate)}% won ·{" "}
                  <span className={pnlClass(g.totalR)}>
                    {g.totalR >= 0 ? "+" : ""}
                    {g.totalR.toFixed(1)}R
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {bySession.length > 0 && (
        <div className="mt-4">
          <p className="flex items-center gap-1 text-sm font-medium">
            By session
            <InfoTip title="Results by session">
              Where each trade opened: Asia, London or New York. Many strategies only work in one
              session. London and New York overlap from 12:00 to 16:00 UTC, so a trade then counts
              in both.
            </InfoTip>
          </p>
          <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-3">
            {bySession.map((g) => (
              <li
                key={g.session}
                className="border-border flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
              >
                <span className="font-medium">{g.session}</span>
                <span className="text-muted text-xs tabular-nums">
                  {g.trades} · {Math.round(g.winRate)}% won ·{" "}
                  <span className={pnlClass(g.totalR)}>
                    {g.totalR >= 0 ? "+" : ""}
                    {g.totalR.toFixed(1)}R
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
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
              <Fragment key={t.id}>
                <tr className="border-border border-t align-top">
                  <td className="py-1.5">
                    {new Date(t.openedAt * 1000).toLocaleString(undefined, {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {t.note && <span className="text-muted block text-xs">{t.note}</span>}
                    <span className="mt-1 flex flex-wrap items-center gap-1">
                      {(t.tags ?? []).map((x) => (
                        <TagChip key={x} tag={x} />
                      ))}
                      <button
                        type="button"
                        onClick={() => setEditing(editing === t.id ? null : t.id)}
                        aria-expanded={editing === t.id}
                        title="Tag the setup and any mistakes"
                        className="text-muted hover:text-foreground flex items-center gap-0.5 text-[11px]"
                      >
                        <Tag className="size-3" /> {t.tags?.length ? "Edit" : "Tag"}
                      </button>
                    </span>
                  </td>
                  <td className={cn("py-1.5", t.side === "buy" ? "text-profit" : "text-loss")}>
                    {t.side === "buy" ? "Buy" : "Sell"}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatQuote(t.entry)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatQuote(t.exit)}</td>
                  <td className="text-muted hidden py-1.5 pl-6 sm:table-cell">
                    {t.reason === "target"
                      ? "Target hit"
                      : t.reason === "stop"
                        ? t.exit === t.entry
                          ? "Stopped at break even"
                          : "Stopped out"
                        : "Closed by you"}
                  </td>
                  <td className={cn("py-1.5 text-right tabular-nums", pnlClass(t.pnl))}>
                    {signed(t.pnl)}{" "}
                    <span className="text-muted text-xs">
                      {t.r >= 0 ? "+" : ""}
                      {t.r.toFixed(1)}R
                    </span>
                  </td>
                </tr>
                {editing === t.id && (
                  <tr>
                    <td colSpan={6} className="pb-3">
                      <div className="bg-surface-raised rounded-lg p-3">
                        <TagPicker
                          value={t.tags ?? []}
                          onChange={(next) => onTags(t.id, next)}
                          extra={usedTags}
                        />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      {recent.length === 0 && (
        <p className="text-muted mt-4 text-sm">
          Finished trades appear here with your win rate, average R and more.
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

/** The starting balance, changeable at any time: the scorecard recalculates from it. */
function BalanceEdit({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  if (text === null)
    return (
      <button
        type="button"
        onClick={() => setText(String(value))}
        title="Change the starting balance"
        className="text-foreground decoration-border font-medium underline decoration-dashed underline-offset-4"
      >
        {formatMoney(value)}
      </button>
    );
  const save = () => {
    const v = Number(text);
    if (v > 0) onChange(v);
    setText(null);
  };
  return (
    <input
      autoFocus
      type="number"
      min={1}
      step="any"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setText(null);
      }}
      aria-label="Starting balance"
      className="border-brand bg-surface h-6 w-28 rounded border px-1.5 tabular-nums outline-none"
    />
  );
}
