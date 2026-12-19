"use client";
/**
 * The candles around one trade, and the replay over them: how many are showing,
 * and whether more appear by themselves. The journal's replay chart and the
 * mentor's review chart both draw from this.
 *
 * Data: Binance for crypto (no key needed), our /api/forex/candles route for
 * forex. A made-up trade brings its own candles. A trade that is still running
 * gets new candles, and its newest one moves with the live price.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { mergeBars, type VelaBar } from "@/features/charting/bars";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { useLiveTick } from "@/features/market/live-store";
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import { BARS_AFTER, stepsFor, type Step } from "./replay-timeframes";
import { withLivePrice, type ReplayTrade } from "./replay-trade";

/** Replay speed 1: one candle every REPLAY_MS. */
const REPLAY_MS = 350;
/** How often a running trade asks for new candles; the live price moves the newest one in between. */
const NEW_CANDLES_MS = 20_000;
/** The most one answer from a price source holds. */
const MOST_CANDLES = 1000;

type Row = [number, string, string, string, string, string];
type Loaded = { bars: VelaBar[]; interval: string; barMs: number };
const NOTHING: Loaded = { bars: [], interval: "", barMs: 0 };

type When = Pick<ReplayTrade, "symbol" | "openedAt" | "closedAt">;

async function loadStep(
  trade: When,
  step: Step,
  { before, after }: { before: number; after: number },
  signal: AbortSignal,
) {
  // Merged candles need several of the source's for each one of ours.
  const sourceMs = step.ms / step.factor;
  const sourceBefore = Math.min(before * step.factor, MOST_CANDLES / 2);
  const url = klinesUrl(trade.symbol, step.api, {
    limit: MOST_CANDLES,
    // Before 1970 there is nothing to ask for, and monthly candles would get there.
    startTime: Math.max(0, trade.openedAt - sourceBefore * sourceMs),
    endTime: Math.min((trade.closedAt ?? Infinity) + after * step.ms, Date.now()),
  });
  const rows = await fetchKlines<Row>(url, signal);
  const bars = rows.map(([t, o, h, l, c, v]) => ({
    time: t,
    open: Number(o),
    high: Number(h),
    low: Number(l),
    close: Number(c),
    volume: Number(v) || 0,
  }));
  return step.factor > 1 ? mergeBars(bars, step.ms, step.months) : bars;
}

/** A made-up trade's own candles, merged when bigger ones are asked for. */
function madeUpCandles({ bars, interval }: NonNullable<ReplayTrade["madeUp"]>, wanted: string) {
  const own = intervalSpec(interval)?.ms ?? 0;
  const ask = intervalSpec(wanted);
  return ask && (ask.months || ask.ms > own)
    ? {
        bars: mergeBars(bars, ask.ms, ask.months ?? (ask.ms ? undefined : 1)),
        interval: ask.value,
        barMs: ask.ms,
      }
    : { bars, interval, barMs: own };
}

export function useTradeCandles(
  trade: ReplayTrade,
  {
    interval,
    barsBefore,
    barsAfter = BARS_AFTER,
    opensOn,
  }: {
    interval: string;
    /** Candles to load before the entry. */
    barsBefore: number;
    /** Candles to load after the exit. */
    barsAfter?: number;
    /** Where it opens: at the entry, with what came next hidden, or with everything showing. */
    opensOn: "entry" | "end";
  },
) {
  const { symbol, openedAt, closedAt, madeUp } = trade;
  const running = closedAt === null;
  /** When the page opened: a running trade's candle size stays put while you look at it. */
  const [openedPageAt] = useState(() => Date.now());
  const endsAt = closedAt ?? openedPageAt;
  const livePrice = useLiveTick(symbol)?.price;
  const [loaded, setLoaded] = useState(NOTHING);
  /** Which candles the last answer was for; the ones asked for now may still be on their way. */
  const [answeredFor, setAnsweredFor] = useState("");
  const bars = useMemo(
    () => (running && !madeUp ? withLivePrice(loaded.bars, livePrice) : loaded.bars),
    [loaded, running, madeUp, livePrice],
  );
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  // Markets Jaguar has no prices for (US30 from an imported history) can't be replayed.
  const known = !!marketInfo(symbol);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(known ? "loading" : "error");
  /** The moment a replay stopped at, to find it again on other candles. null at the end. */
  const stoppedAt = useRef<number | null>(null);
  useEffect(() => {
    stoppedAt.current = shown < bars.length ? (bars[shown - 1]?.time ?? null) : null;
  }, [shown, bars]);

  // ---- Load them, for this timeframe ----
  useEffect(() => {
    if (!known) return;
    const controller = new AbortController();
    const when = { symbol, openedAt, closedAt };
    const room = { before: barsBefore, after: barsAfter };
    let again: number | undefined;
    const open = (next: Loaded) => {
      const upTo = (time: number) =>
        Math.max(1, next.bars.findLastIndex((b) => b.time <= time) + 1);
      const stopped = stoppedAt.current;
      setLoaded(next);
      setAnsweredFor(interval);
      setShown(
        opensOn === "entry" && !running
          ? upTo(openedAt)
          : stopped === null
            ? next.bars.length
            : upTo(stopped),
      );
      setPlaying(false);
      setStatus("ready");
    };
    /** New candles for a running trade. Someone replaying it stays where they are. */
    const follow = (step: Step, had: number) => {
      again = window.setTimeout(async () => {
        const next = await loadStep(when, step, room, controller.signal).catch(() => []);
        if (controller.signal.aborted) return;
        // A failed or shorter answer changes nothing: the next one will do.
        if (next.length >= had) {
          setLoaded((was) => ({ ...was, bars: next }));
          setShown((n) => (n >= had ? next.length : n));
        }
        follow(step, Math.max(had, next.length));
      }, NEW_CANDLES_MS);
    };
    const load = async () => {
      if (madeUp) return open(madeUpCandles(madeUp, interval));
      for (const step of stepsFor(interval, endsAt - openedAt)) {
        const next = await loadStep(when, step, room, controller.signal);
        if (!next.length) continue;
        open({ bars: next, interval: step.value, barMs: step.ms });
        if (running) follow(step, next.length);
        return;
      }
      setStatus("error");
    };
    // Not during the effect itself: a made-up trade's candles are there at once.
    const start = window.setTimeout(() => {
      load().catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setStatus("error");
      });
    });
    return () => {
      controller.abort();
      window.clearTimeout(start);
      window.clearTimeout(again);
    };
  }, [
    known,
    running,
    symbol,
    openedAt,
    closedAt,
    madeUp,
    endsAt,
    interval,
    barsBefore,
    barsAfter,
    opensOn,
  ]);

  // ---- Replay timer ----
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setShown((n) => {
        if (n >= bars.length) {
          setPlaying(false);
          return n;
        }
        return n + 1;
      });
    }, REPLAY_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, bars.length, speed]);

  /** The candle they got in on. */
  const entryAt = bars.findLastIndex((b) => b.time <= openedAt);
  const atEnd = shown >= bars.length;
  const current = bars[Math.min(shown, bars.length) - 1];
  const phase: Phase = !current
    ? "loading"
    : shown <= entryAt
      ? "before"
      : running && atEnd
        ? "now"
        : // A finished trade whose exit is in the newest candle has no candle after it.
          running || (!atEnd && current.time <= endsAt)
          ? "open"
          : "after";
  const jump = (n: number) => {
    setPlaying(false);
    setShown(n);
  };

  return {
    bars,
    /** The candles on screen: bigger than asked for when small ones aren't kept, or can't hold the trade. */
    interval: loaded.interval,
    barMs: loaded.barMs,
    isLoading: answeredFor !== interval,
    known,
    status,
    shown,
    entryAt,
    atEnd,
    phase,
    playing,
    speed,
    setSpeed,
    togglePlay: () => {
      // At the end there is nothing left to play, so start again from the entry.
      if (atEnd) setShown(entryAt + 1);
      setPlaying(!playing);
    },
    /** These pause it there. */
    toEntry: () => jump(entryAt + 1),
    toEnd: () => jump(bars.length),
    step: (by: 1 | -1) => jump(Math.max(1, Math.min(bars.length, shown + by))),
  };
}

export type Phase = "loading" | "before" | "open" | "now" | "after";
export type TradeCandles = ReturnType<typeof useTradeCandles>;
