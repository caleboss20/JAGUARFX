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
import { exitsOf } from "@/features/trade/trade-parts";
import { Camera, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { VelaBar } from "@/features/charting/bars";
import { ChartGuard } from "@/features/charting/chart-guard";
import { readPalette, TP_BLUE } from "@/features/charting/chart-palette";
import type { Marker } from "@/features/charting/chart-api";
import { useGivenChart } from "@/features/charting/use-given-chart";
import { cn } from "@/lib/utils";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { marketInfo, TRADE_INTERVALS } from "@/features/market/symbols";
import type { Drawing } from "@/features/trade/drawings-store";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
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

/** In a guard: if the chart breaks, the rest of the review carries on. */
export function TradeReplayChart(props: Parameters<typeof Chart>[0]) {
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
  const [all, setAll] = useState<VelaBar[]>([]);
  /** The timeframe of those candles. */
  const [allTf, setAllTf] = useState("");
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Markets Jaguar has no prices for (US30 from an imported history) can't be replayed.
  const known = !!marketInfo(trade.symbol);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(known ? "loading" : "error");
  /** Set when an older trade had to be shown on bigger candles than this view's. */
  const [stepped, setStepped] = useState<string | null>(null);
  const tf = timeframesFor(trade.closedAt - trade.openedAt)[view];
  const {
    engine,
    status: chartStatus,
    getApis,
  } = useGivenChart(containerRef, {
    symbol: trade.symbol,
    interval: allTf || tf.api,
    bars: all,
    shown,
    view: (n) => ({ from: n - BARS_BEFORE, to: n + BARS_AFTER }),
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
        const bars = rows.map(([t, o, h, l, c, v]) => ({
          time: t,
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
          volume: Number(v) || 0,
        }));
        setAll(bars);
        setAllTf(step.value);
        // Start the replay at the candle you entered on.
        const entryIdx = bars.findLastIndex((b) => b.time <= trade.openedAt);
        setShown(Math.max(1, entryIdx + 1));
        setPlaying(false);
        setStepped(step.value === tf.api ? null : step.value);
        setStatus("ready");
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
    return () => controller.abort();
  }, [known, trade.symbol, trade.openedAt, trade.closedAt, tf.api, tf.ms]);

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
      ...exitsOf(trade).map((x) => ({
        at: x.at,
        time: 0,
        position: (buy ? "aboveBar" : "belowBar") as Marker["position"],
        color: x.pnl >= 0 ? p.profit : p.loss,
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
      candles.createPriceLine({
        price: trade.initialStopLoss ?? trade.stopLoss,
        color: p.loss,
        dashed: true,
        title: "Stop",
      }),
      ...(trade.takeProfit !== undefined
        ? [
            candles.createPriceLine({
              price: trade.takeProfit,
              color: TP_BLUE,
              dashed: true,
              title: "Target",
            }),
          ]
        : []),
    ];
    return () => lines.forEach((l) => candles.removePriceLine(l));
  }, [engine, trade]);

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
    : current.time < trade.openedAt
      ? "Before your entry"
      : current.time <= trade.closedAt
        ? "Trade open"
        : "After your exit";

  async function saveImage() {
    const canvas = await engine?.picture();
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
          onClick={() => setPlaying((p) => !p)}
          disabled={!ready || atEnd}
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
