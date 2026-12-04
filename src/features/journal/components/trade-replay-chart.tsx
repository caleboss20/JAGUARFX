"use client";
/**
 * The journal's automatic trade chart: the real candles around a closed
 * trade, with the drawings you had on the chart when you entered (captured
 * automatically), your entry / stop / target lines, and entry / exit marks.
 *
 * It opens at the MOMENT YOU ENTERED, with later candles hidden. Press play
 * and the candles appear one by one until your exit and a little beyond, so
 * you can relive the trade instead of looking at a screenshot.
 *
 * Three views, picked from how long the trade lasted:
 *   Big picture (higher timeframe) · Setup · Entry (lowest timeframe)
 *
 * Data: the candles for the trade's time window: Binance for crypto (no key
 * needed), our /api/forex/candles route (Yahoo Finance) for forex.
 */
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineStyle,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { Camera, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import type { Drawing } from "@/features/trade/drawings-store";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
import { readPalette, withAlpha } from "@/features/trade/components/trade-chart";
import type { Candle } from "../trade-story";

/** Timeframes the views choose from (Binance interval + length). */
const TIMEFRAMES = [
  { api: "1m", label: "1m", ms: 60_000 },
  { api: "5m", label: "5m", ms: 300_000 },
  { api: "15m", label: "15m", ms: 900_000 },
  { api: "1h", label: "1h", ms: 3_600_000 },
  { api: "4h", label: "4h", ms: 14_400_000 },
  { api: "1d", label: "1D", ms: 86_400_000 },
] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

/** Candles to show before the entry, and after the exit, for context. */
const BARS_BEFORE = 80;
const BARS_AFTER = 30;
/** Replay speed: one candle every REPLAY_MS. */
const REPLAY_MS = 350;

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

export function TradeReplayChart({
  trade,
  drawings,
  view,
  onCandles,
  compact = false,
}: {
  trade: ClosedTrade;
  /** Drawings captured at entry (empty when none were on the chart). */
  drawings: Drawing[];
  view: ViewId;
  /** The loaded candles (for "How the trade played out"), with their length in ms. */
  onCandles?: (candles: Candle[], barMs: number) => void;
  /** Smaller chart (day preview): shorter, without the image button. */
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const [all, setAll] = useState<CandlestickData<UTCTimestamp>[]>([]);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Markets Jaguar has no prices for (US30 from an imported history) can't be replayed.
  const known = !!marketInfo(trade.symbol);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(known ? "loading" : "error");
  /** Set when an older trade had to be shown on bigger candles than this view's. */
  const [stepped, setStepped] = useState<string | null>(null);
  const [chartGen, setChartGen] = useState(0);
  const tf = timeframesFor(trade.closedAt - trade.openedAt)[view];
  const onCandlesRef = useRef(onCandles);
  useEffect(() => {
    onCandlesRef.current = onCandles;
  }, [onCandles]);

  // ---- Create the chart once ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const p = readPalette(el);
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        attributionLogo: false,
        background: { type: ColorType.Solid, color: p.surface },
        textColor: p.muted,
        fontFamily: getComputedStyle(el).fontFamily,
      },
      grid: {
        vertLines: { color: withAlpha(p.foreground, 0.05) },
        horzLines: { color: withAlpha(p.foreground, 0.05) },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: p.profit,
      downColor: p.loss,
      wickUpColor: p.profit,
      wickDownColor: p.loss,
      borderVisible: false,
    });
    // Hidden volume series: the drawing layer's VWAP / volume tools read it.
    const volume = chart.addSeries(HistogramSeries, { visible: false, priceScaleId: "" });
    chartRef.current = chart;
    candlesRef.current = candles;
    volumeRef.current = volume;
    markersRef.current = createSeriesMarkers(candles, []);
    setChartGen((g) => g + 1);
    return () => {
      // Let a paint the chart already queued finish first, or it throws
      // "Object is disposed" when you leave the page.
      requestAnimationFrame(() => chart.remove());
      chartRef.current = candlesRef.current = volumeRef.current = null;
    };
  }, []);

  // ---- Load the candles around the trade for this view's timeframe ----
  // Small candles are only kept for recent weeks (forex 1m: 7 days, 15m: 59
  // days), so an older trade (often an imported one) steps up to the next
  // bigger timeframe that still has prices, up to daily candles.
  useEffect(() => {
    if (!chartGen || !known) return;
    const controller = new AbortController();
    const ladder = TRADE_INTERVALS.filter(
      (i) => i.group !== "Seconds" && i.ms >= tf.ms && i.ms <= 86_400_000,
    );
    if (!ladder.some((i) => i.value === tf.api))
      ladder.unshift({ ...ladder[0], value: tf.api, ms: tf.ms } as (typeof ladder)[number]);
    (async () => {
      for (const step of ladder) {
        const start = trade.openedAt - BARS_BEFORE * step.ms;
        const end = Math.min(trade.closedAt + BARS_AFTER * step.ms, Date.now());
        // Binance for crypto, our /api/forex/candles (Kraken, Yahoo) for forex.
        const url = klinesUrl(trade.symbol, step.value, {
          limit: 1000,
          startTime: start,
          endTime: end,
        });
        const rows = await fetchKlines<Row>(url, controller.signal);
        if (!rows.length) continue;
        const bars = rows.map(([t, o, h, l, c]) => ({
          time: (t / 1000) as UTCTimestamp,
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
        }));
        setAll(bars);
        volumeRef.current?.setData(
          rows.map(([t, , , , , v]) => ({ time: (t / 1000) as UTCTimestamp, value: Number(v) })),
        );
        // Start the replay at the candle you entered on.
        const entryIdx = bars.findLastIndex((b) => b.time * 1000 <= trade.openedAt);
        setShown(Math.max(1, entryIdx + 1));
        setPlaying(false);
        setStepped(step.value === tf.api ? null : step.value);
        setStatus("ready");
        onCandlesRef.current?.(
          bars.map((b) => ({ time: b.time * 1000, high: b.high, low: b.low })),
          step.ms,
        );
        return;
      }
      setStatus("error");
    })().catch((e: unknown) => {
      if ((e as Error).name !== "AbortError") setStatus("error");
    });
    return () => controller.abort();
  }, [chartGen, known, trade.symbol, trade.openedAt, trade.closedAt, tf.api, tf.ms]);

  // ---- Show candles 1..shown, with the trade's lines and marks ----
  const shownRef = useRef(0);
  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    if (!chart || !candles || !all.length) return;
    const n = Math.min(shown, all.length);
    if (n === shownRef.current + 1 && shownRef.current > 0) candles.update(all[n - 1]);
    else {
      candles.setData(all.slice(0, n));
      chart.timeScale().setVisibleLogicalRange({ from: n - BARS_BEFORE, to: n + BARS_AFTER });
    }
    shownRef.current = n;

    const lastShown = all[n - 1].time * 1000;
    const p = readPalette(containerRef.current!);
    const marks = [
      {
        time: trade.openedAt,
        position: trade.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
        color: p.brand,
        shape: trade.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
        text: "Entry",
      },
      {
        time: trade.closedAt,
        position: trade.side === "buy" ? ("aboveBar" as const) : ("belowBar" as const),
        color: trade.pnl >= 0 ? p.profit : p.loss,
        shape: "circle" as const,
        text: "Exit",
      },
    ]
      .filter((m) => m.time <= lastShown + tf.ms)
      .map((m) => ({
        ...m,
        // Snap to the candle the moment falls in.
        time: (Math.floor(m.time / tf.ms) * (tf.ms / 1000)) as UTCTimestamp,
      }));
    markersRef.current?.setMarkers(marks);
  }, [all, shown, trade, tf.ms]);

  // Entry / stop / target lines (drawn once per load).
  useEffect(() => {
    const candles = candlesRef.current;
    if (!candles || status !== "ready") return;
    const p = readPalette(containerRef.current!);
    const lines = [
      candles.createPriceLine({ price: trade.entry, color: p.muted, lineWidth: 1, title: "Entry" }),
      candles.createPriceLine({
        price: trade.initialStopLoss ?? trade.stopLoss,
        color: p.loss,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        title: "Stop",
      }),
      ...(trade.takeProfit !== undefined
        ? [
            candles.createPriceLine({
              price: trade.takeProfit,
              color: "#2962ff",
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              title: "Target",
            }),
          ]
        : []),
    ];
    return () => lines.forEach((l) => candles.removePriceLine(l));
  }, [status, trade]);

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

  const getApis = useCallback(
    () =>
      chartRef.current && candlesRef.current
        ? {
            chart: chartRef.current,
            series: candlesRef.current,
            volume: volumeRef.current ?? undefined,
          }
        : null,
    [],
  );

  const entryIdx = all.findLastIndex((b) => b.time * 1000 <= trade.openedAt);
  const atEnd = shown >= all.length;
  const current = all[Math.min(shown, all.length) - 1];
  const phase = !current
    ? ""
    : current.time * 1000 < trade.openedAt
      ? "Before your entry"
      : current.time * 1000 <= trade.closedAt
        ? "Trade open"
        : "After your exit";

  function saveImage() {
    const canvas = chartRef.current?.takeScreenshot();
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `jaguar-trade-${trade.symbol}-${view}.png`;
    link.click();
  }

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          "border-border relative overflow-hidden rounded-lg border",
          compact ? "h-[220px]" : "h-[340px]",
        )}
      >
        <div ref={containerRef} className="absolute inset-0" />
        <DrawingLayer
          getApis={getApis}
          ready={status === "ready"}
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
        {status !== "ready" && (
          <div className="bg-surface text-muted absolute inset-0 grid place-items-center text-[12px]">
            {status === "loading"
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
          onClick={() => setPlaying((p) => !p)}
          disabled={status !== "ready" || atEnd}
          className="bg-brand text-brand-foreground flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold disabled:opacity-40"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {playing ? "Pause" : shown > entryIdx + 1 ? "Continue" : "Replay the trade"}
        </button>
        <IconButton
          label="Back to your entry"
          onClick={() => {
            setPlaying(false);
            setShown(entryIdx + 1);
          }}
        >
          <RotateCcw className="size-3.5" />
        </IconButton>
        <IconButton
          label="Show everything"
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
            phase === "Trade open" ? "bg-brand/15 text-brand-ink" : "bg-foreground/5 text-muted",
          )}
        >
          {phase}
        </span>
        <span className="text-muted ml-auto">{stepped ?? tf.label} candles</span>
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
