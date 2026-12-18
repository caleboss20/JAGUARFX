"use client";
/**
 * The automatic trade chart: the real candles around a trade from your journal,
 * or a student's class trade (classes/mentor/components/trade-page.tsx), with the drawings you had on the chart when you entered (captured
 * automatically), your entry / stop / target lines, and entry / exit marks.
 *
 * It opens at the MOMENT YOU ENTERED, with later candles hidden. Press play
 * and the candles appear one by one until your exit and a little beyond, so
 * you can relive the trade instead of looking at a screenshot.
 *
 * Three views, picked from how long the trade lasted:
 *   Big picture (higher timeframe) · Setup · Entry (lowest timeframe)
 *
 * A trade that is still running opens at this moment instead, and its newest
 * candle moves with the live price.
 *
 * Data: the candles for the trade's time window: Binance for crypto (no key
 * needed), our /api/forex/candles route (Yahoo Finance) for forex.
 */
import { Camera, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { VelaBar } from "@/features/charting/bars";
import { ChartGuard } from "@/features/charting/chart-guard";
import { readPalette, TP_BLUE } from "@/features/charting/chart-palette";
import type { Marker } from "@/features/charting/chart-api";
import { useGivenChart } from "@/features/charting/use-given-chart";
import { cn } from "@/lib/utils";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { useLiveTick } from "@/features/market/live-store";
import { marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import type { Drawing } from "@/features/trade/drawings-store";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
import { replayOf, withLivePrice, type ReplayTrade } from "../replay-trade";
import type { Candle } from "../trade-story";

/** Timeframes the views choose from (Binance interval + length). */
export const TIMEFRAMES = [
  { api: "1m", label: "1m", ms: 60_000 },
  { api: "5m", label: "5m", ms: 300_000 },
  { api: "15m", label: "15m", ms: 900_000 },
  { api: "1h", label: "1h", ms: 3_600_000 },
  { api: "4h", label: "4h", ms: 14_400_000 },
  { api: "1d", label: "1D", ms: 86_400_000 },
] as const;
type Timeframe = (typeof TIMEFRAMES)[number];
export type TimeframeId = Timeframe["api"];

/** Candles loaded before the trade on the large chart, where there is room to scroll back. */
const LARGE_BARS_BEFORE = 300;
/** One answer from a price source holds at most 1000 candles, with those before and after the trade. */
const MOST_TRADE_BARS = 600;

/** Small candles can't hold a trade that ran for days. */
export const fitsTimeframe = (durationMs: number, t: Timeframe) =>
  durationMs / t.ms <= MOST_TRADE_BARS;

/** Candles to show before the entry, and after the exit, for context. */
const BARS_BEFORE = 80;
/** Of the shading behind a trade: there, but never louder than the candles. */
const ZONE_OPACITY = 0.1;
/** The large chart keeps the entry in view, with this many candles before it... */
const BEFORE_ENTRY = 30;
/** ...unless that would squeeze in more candles than anyone can read. */
const MOST_IN_VIEW = 260;
const BARS_AFTER = 30;
/** Replay speed: one candle every REPLAY_MS. */
const REPLAY_MS = 350;
/** How often a running trade asks for new candles; the live price moves the newest one in between. */
const NEW_CANDLES_MS = 20_000;

export type ViewId = "big" | "setup" | "entry";
export const VIEWS: { id: ViewId; label: string; hint: string }[] = [
  { id: "big", label: "Big picture", hint: "Higher timeframe: the trend and key levels" },
  { id: "setup", label: "Setup", hint: "The pattern or zone you traded" },
  { id: "entry", label: "Entry", hint: "Lowest timeframe: exactly how you got in and out" },
];

/**
 * Timeframe for each view. The Entry view uses the smallest timeframe where
 * the trade spans at most ~60 candles; Setup is one step up, Big picture three.
 */
export function timeframesFor(durationMs: number): Record<ViewId, Timeframe> {
  let i = TIMEFRAMES.findIndex((t) => durationMs / t.ms <= 60);
  if (i < 0) i = TIMEFRAMES.length - 1;
  const at = (k: number) => TIMEFRAMES[Math.min(k, TIMEFRAMES.length - 1)];
  return { entry: at(i), setup: at(i + 1), big: at(i + 3) };
}

type Row = [number, string, string, string, string, string];

type ChartProps = Parameters<typeof Chart>[0];

/** One of your own trades. */
export function TradeReplayChart({
  trade,
  ...rest
}: Omit<ChartProps, "trade"> & { trade: ClosedTrade }) {
  const replay = useMemo(() => replayOf(trade), [trade]);
  return <ReplayChart trade={replay} {...rest} />;
}

/** Any trade. In a guard: if the chart breaks, the rest of the page carries on. */
export function ReplayChart(props: ChartProps) {
  return (
    <ChartGuard>
      <Chart {...props} />
    </ChartGuard>
  );
}

function Chart({
  trade,
  drawings,
  view,
  onCandles,
  compact = false,
  whose = "your",
  timeframe,
  fill = false,
}: {
  /** Keep the same object between renders: a new one draws its lines again. */
  trade: ReplayTrade;
  /** Drawings captured at entry (empty when none were on the chart). */
  drawings: Drawing[];
  view: ViewId;
  /** The loaded candles (for "How the trade played out"), with their length in ms. */
  onCandles?: (candles: Candle[], barMs: number) => void;
  /** Smaller chart (day preview): shorter, without the image button. */
  compact?: boolean;
  /** "their" when a mentor looks at a student's trade. */
  whose?: "your" | "their";
  /** One picked by hand, instead of the view's own. This makes the chart large. */
  timeframe?: TimeframeId;
  /** Takes the height of the box it is in, instead of its own. */
  fill?: boolean;
}) {
  const running = trade.closedAt === null;
  /** When the page opened: a running trade's timeframe stays put while you look at it. */
  const [openedPageAt] = useState(() => Date.now());
  const endsAt = trade.closedAt ?? openedPageAt;
  const livePrice = useLiveTick(trade.symbol)?.price;
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<VelaBar[]>([]);
  const all = useMemo(
    () => (running && !trade.madeUp ? withLivePrice(loaded, livePrice) : loaded),
    [loaded, running, trade.madeUp, livePrice],
  );
  /** The timeframe of those candles. */
  const [allTf, setAllTf] = useState("");
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Markets Jaguar has no prices for (US30 from an imported history) can't be replayed.
  const known = !!marketInfo(trade.symbol);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(known ? "loading" : "error");
  /** Set when an older trade had to be shown on bigger candles than this view's. */
  const [stepped, setStepped] = useState<string | null>(null);
  const large = timeframe !== undefined;
  const barsBefore = large ? LARGE_BARS_BEFORE : BARS_BEFORE;
  const tf =
    TIMEFRAMES.find((t) => t.api === timeframe) ?? timeframesFor(endsAt - trade.openedAt)[view];
  /** The first candle on screen when `n` are shown. */
  const firstInView = (n: number) => {
    const usual = n - BARS_BEFORE;
    if (!large) return usual;
    const entryAt = all.findLastIndex((b) => b.time <= trade.openedAt);
    const withEntry = Math.min(usual, entryAt - BEFORE_ENTRY);
    return n - withEntry <= MOST_IN_VIEW ? withEntry : usual;
  };
  const {
    engine,
    status: chartStatus,
    getApis,
  } = useGivenChart(containerRef, {
    symbol: trade.symbol,
    interval: allTf || tf.api,
    bars: all,
    shown,
    view: (n) => ({ from: firstInView(n), to: n + BARS_AFTER }),
    drawings,
  });
  const ready = status === "ready" && chartStatus === "ready";
  const onCandlesRef = useRef(onCandles);
  useEffect(() => {
    onCandlesRef.current = onCandles;
  }, [onCandles]);

  // ---- Load the candles around the trade for this view's timeframe ----
  // Small candles are only kept for recent weeks (forex 1m: 7 days, 15m: 59
  // days), so an older trade (often an imported one) steps up to the next
  // bigger timeframe that still has prices, up to daily candles.
  useEffect(() => {
    if (!known) return;
    const controller = new AbortController();
    /** Puts candles on the chart; a running trade opens on the newest one. */
    const open = (bars: VelaBar[], interval: string) => {
      setLoaded(bars);
      setAllTf(interval);
      const entryIdx = bars.findLastIndex((b) => b.time <= trade.openedAt);
      // A mentor first sees how it went, entry to exit; your own replay starts at the entry.
      setShown(running || large ? bars.length : Math.max(1, entryIdx + 1));
      setPlaying(false);
      setStatus("ready");
    };
    if (trade.madeUp) {
      const { bars, interval } = trade.madeUp;
      // Not during the effect itself, like the loaded candles below.
      const id = window.setTimeout(() => open(bars, interval));
      return () => window.clearTimeout(id);
    }
    let again: number | undefined;
    const load = async (step: { value: string; ms: number }) => {
      const url = klinesUrl(trade.symbol, step.value, {
        limit: 1000,
        startTime: trade.openedAt - barsBefore * step.ms,
        endTime: Math.min((trade.closedAt ?? Infinity) + BARS_AFTER * step.ms, Date.now()),
      });
      const rows = await fetchKlines<Row>(url, controller.signal);
      return rows.map(([t, o, h, l, c, v]) => ({
        time: t,
        open: Number(o),
        high: Number(h),
        low: Number(l),
        close: Number(c),
        volume: Number(v) || 0,
      }));
    };
    /** New candles for a running trade. Someone replaying it stays where they are. */
    const follow = (step: { value: string; ms: number }, had: number) => {
      again = window.setTimeout(async () => {
        const bars = await load(step).catch(() => []);
        if (controller.signal.aborted) return;
        // A failed or shorter answer changes nothing: the next one will do.
        if (bars.length >= had) {
          setLoaded(bars);
          setShown((n) => (n >= had ? bars.length : n));
        }
        follow(step, Math.max(had, bars.length));
      }, NEW_CANDLES_MS);
    };
    const ladder = TRADE_INTERVALS.filter(
      (i) => i.group !== "Seconds" && i.ms >= tf.ms && i.ms <= 86_400_000,
    );
    if (!ladder.some((i) => i.value === tf.api))
      ladder.unshift({ ...ladder[0], value: tf.api, ms: tf.ms } as (typeof ladder)[number]);
    (async () => {
      for (const step of ladder) {
        // Binance for crypto, our /api/forex/candles (Kraken, Yahoo) for forex.
        const bars = await load(step);
        if (!bars.length) continue;
        open(bars, step.value);
        setStepped(step.value === tf.api ? null : step.value);
        if (running) follow(step, bars.length);
        onCandlesRef.current?.(
          bars.map((b) => ({ time: b.time, high: b.high, low: b.low })),
          step.ms,
        );
        return;
      }
      setStatus("error");
    })().catch((e: unknown) => {
      if ((e as Error).name !== "AbortError") setStatus("error");
    });
    return () => {
      controller.abort();
      window.clearTimeout(again);
    };
  }, [
    known,
    running,
    trade.symbol,
    trade.openedAt,
    trade.closedAt,
    trade.madeUp,
    tf.api,
    tf.ms,
    barsBefore,
    large,
  ]);

  // ---- Entry and exit marks, once their candles are showing ----
  useEffect(() => {
    if (!engine || !all.length) return;
    const lastShown = all[Math.max(1, Math.min(shown, all.length)) - 1].time;
    const p = readPalette(containerRef.current!);
    const buy = trade.side === "buy";
    const marks: (Marker & { at: number })[] = [
      {
        at: trade.openedAt,
        time: 0,
        position: buy ? "belowBar" : "aboveBar",
        color: p.brand,
        shape: buy ? "arrowUp" : "arrowDown",
        text: "Entry",
      },
      // Each real exit: parts closed early ("Part 1"...), then the rest. Never the
      // average of them, which is a price you didn't get.
      ...trade.exits.map((x) => ({
        at: x.at,
        time: 0,
        position: (buy ? "aboveBar" : "belowBar") as Marker["position"],
        color: x.won ? p.profit : p.loss,
        shape: "circle" as const,
        text: x.label,
        price: x.price,
      })),
    ];
    engine.setMarkers(
      marks.flatMap((m) => {
        // The candle the moment falls in.
        const bar = all.findLast((b) => b.time <= m.at) ?? all[0];
        return bar.time <= lastShown ? [{ ...m, time: bar.time / 1000 }] : [];
      }),
    );
  }, [engine, all, shown, trade]);

  // Entry / stop / target lines (drawn once per load).
  useEffect(() => {
    if (!engine) return;
    const p = readPalette(containerRef.current!);
    const { candles } = engine;
    const lines = [
      candles.createPriceLine({ price: trade.entry, color: p.muted, title: "Entry" }),
      ...(trade.stop !== null
        ? [
            candles.createPriceLine({
              price: trade.stop,
              color: p.loss,
              dashed: true,
              title: "Stop",
            }),
          ]
        : []),
      ...(trade.target !== null
        ? [
            candles.createPriceLine({
              price: trade.target,
              color: TP_BLUE,
              dashed: true,
              title: "Target",
            }),
          ]
        : []),
    ];
    return () => lines.forEach((l) => candles.removePriceLine(l));
  }, [engine, trade]);

  // ---- The trade itself, shaded behind the candles ----
  // From the entry to the exit (or to now): red down to the stop, blue up to the
  // target, and a line from where they got in to where they got out.
  const storyRef = useRef({ all, shown, trade });
  const redrawStory = useRef<() => void>(() => {});
  useEffect(() => {
    storyRef.current = { all, shown, trade };
    redrawStory.current();
  }, [all, shown, trade]);
  useEffect(() => {
    if (!engine) return;
    const p = readPalette(containerRef.current!);
    const { chart, candles } = engine;
    redrawStory.current = candles.drawBehind((g, ratio) => {
      const { all: bars, shown: upTo, trade: t } = storyRef.current;
      const barAt = (at: number) => bars.findLastIndex((b) => b.time <= at);
      const first = barAt(t.openedAt);
      const last = Math.min(upTo - 1, t.closedAt === null ? bars.length - 1 : barAt(t.closedAt));
      if (first < 0 || last < first) return;
      const scale = chart.timeScale();
      const x1 = scale.logicalToCoordinate(first);
      const x2 = scale.logicalToCoordinate(last);
      const entryY = candles.priceToCoordinate(t.entry);
      if (x1 === null || x2 === null || entryY === null) return;
      const half = scale.spacing() / 2;
      const [left, right] = [(x1 - half) * ratio, (x2 + half) * ratio];
      const shade = (price: number | null, color: string) => {
        const y = price === null ? null : candles.priceToCoordinate(price);
        if (y === null) return;
        g.fillStyle = color;
        g.fillRect(left, Math.min(y, entryY) * ratio, right - left, Math.abs(y - entryY) * ratio);
      };
      g.save();
      g.globalAlpha = ZONE_OPACITY;
      shade(t.stop, p.loss);
      shade(t.target, TP_BLUE);
      g.globalAlpha = 1;
      for (const x of t.exits) {
        const bar = barAt(x.at);
        const [endX, endY] = [scale.logicalToCoordinate(bar), candles.priceToCoordinate(x.price)];
        if (bar > last || bar === first || endX === null || endY === null) continue;
        g.strokeStyle = x.won ? p.profit : p.loss;
        g.lineWidth = 1.5 * ratio;
        g.beginPath();
        g.moveTo(x1 * ratio, entryY * ratio);
        g.lineTo(endX * ratio, endY * ratio);
        g.stroke();
      }
      g.restore();
    });
    return () => {
      redrawStory.current = () => {};
    };
  }, [engine]);

  // ---- Replay timer ----
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setShown((n) => {
        if (n >= all.length) {
          setPlaying(false);
          return n;
        }
        return n + 1;
      });
    }, REPLAY_MS);
    return () => window.clearInterval(id);
  }, [playing, all.length]);

  const entryIdx = all.findLastIndex((b) => b.time <= trade.openedAt);
  const atEnd = shown >= all.length;
  const current = all[Math.min(shown, all.length) - 1];
  const phase = !current
    ? ""
    : shown <= entryIdx
      ? `Before ${whose} entry`
      : running && atEnd
        ? "Happening now"
        : running || current.time <= endsAt
          ? "Trade open"
          : `After ${whose} exit`;

  async function saveImage() {
    const canvas = await engine?.picture();
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `jaguar-trade-${trade.symbol}-${view}.png`;
    link.click();
  }

  return (
    <div className={cn("flex flex-col", fill && "h-full")}>
      <div
        className={cn(
          "border-border relative overflow-hidden rounded-lg border",
          fill
            ? "min-h-0 flex-1"
            : compact
              ? "h-[220px]"
              : large
                ? "h-[max(420px,64vh)]"
                : "h-[340px]",
        )}
      >
        <div ref={containerRef} className="absolute inset-0" />
        <DrawingLayer
          getApis={getApis}
          ready={ready}
          symbol={trade.symbol}
          snapshot={drawings}
          tool="cursor"
          onToolChange={() => {}}
          magnet={false}
          locked
          hidden={false}
          selectedId={null}
          onSelect={() => {}}
        />
        {!ready && (
          <div className="bg-surface text-muted absolute inset-0 grid place-items-center text-[12px]">
            {chartStatus === "error"
              ? "The chart couldn't load. Reload the page to try again."
              : status !== "error"
                ? "Loading the chart…"
                : !known
                  ? `Jaguar has no price history for ${trade.symbol} yet, so this trade can't be replayed. Its numbers still count in your Journal and Reports.`
                  : "No prices go back this far for this market, so this trade can't be replayed."}
          </div>
        )}
      </div>

      {stepped && status === "ready" && (
        <p className="text-muted mt-1.5 text-[11.5px]">
          An older trade: smaller candles aren&apos;t kept this far back, so it shows {stepped}{" "}
          candles.
        </p>
      )}
      {/* Replay controls */}
      <div className="mt-2 flex items-center gap-1.5 text-[12px]">
        <button
          type="button"
          onClick={() => {
            // At the end there is nothing left to play, so start again from the entry.
            if (atEnd) setShown(entryIdx + 1);
            setPlaying((p) => !p);
          }}
          disabled={!ready}
          className="bg-brand text-brand-foreground flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold disabled:opacity-40"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {playing ? "Pause" : shown > entryIdx + 1 && !atEnd ? "Continue" : "Replay the trade"}
        </button>
        <IconButton
          label={`Back to ${whose} entry`}
          onClick={() => {
            setPlaying(false);
            setShown(entryIdx + 1);
          }}
        >
          <RotateCcw className="size-3.5" />
        </IconButton>
        <IconButton
          label={running ? "Back to now" : "Show everything"}
          onClick={() => {
            setPlaying(false);
            setShown(all.length);
          }}
        >
          <SkipForward className="size-3.5" />
        </IconButton>
        <span
          className={cn(
            "ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium",
            phase === "Trade open" || phase === "Happening now"
              ? "bg-brand/15 text-brand-ink"
              : "bg-foreground/5 text-muted",
          )}
        >
          {phase}
        </span>
        <span className="text-muted ml-auto">
          {trade.madeUp?.interval ?? stepped ?? tf.label} candles
        </span>
        {!compact && (
          <IconButton label="Save chart image" onClick={saveImage}>
            <Camera className="size-3.5" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="text-muted hover:text-foreground hover:bg-foreground/5 border-border grid size-8 place-items-center rounded-md border"
    >
      {children}
    </button>
  );
}
