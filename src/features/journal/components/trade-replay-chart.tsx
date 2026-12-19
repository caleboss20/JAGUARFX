"use client";
/**
 * The automatic trade chart: the real candles around a trade from your journal,
 * with the drawings you had on the chart when you entered (captured
 * automatically), your entry / stop / target lines, and entry / exit marks.
 *
 * It opens at the MOMENT YOU ENTERED, with later candles hidden. Press play
 * and the candles appear one by one until your exit and a little beyond, so
 * you can relive the trade instead of looking at a screenshot.
 *
 * Three views, picked from how long the trade lasted:
 *   Big picture (higher timeframe) · Setup · Entry (lowest timeframe)
 *
 * The candles and the replay come from use-trade-candles.ts.
 */
import { Camera, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { ChartGuard } from "@/features/charting/chart-guard";
import { readPalette, TP_BLUE } from "@/features/charting/chart-palette";
import type { Marker } from "@/features/charting/chart-api";
import { paintTradeZones } from "@/features/charting/trade-zones";
import { useGivenChart } from "@/features/charting/use-given-chart";
import { cn } from "@/lib/utils";
import type { Drawing } from "@/features/trade/drawings-store";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
import { timeframesFor, type ViewId } from "../replay-timeframes";
import { replayOf, type ReplayTrade } from "../replay-trade";
import type { Candle } from "../trade-story";
import { useTradeCandles } from "../use-trade-candles";
import { BARS_AFTER } from "../replay-timeframes";

/** Candles to show before the entry, for context. */
const BARS_BEFORE = 80;

export const VIEWS: { id: ViewId; label: string; hint: string }[] = [
  { id: "big", label: "Big picture", hint: "Higher timeframe: the trend and key levels" },
  { id: "setup", label: "Setup", hint: "The pattern or zone you traded" },
  { id: "entry", label: "Entry", hint: "Lowest timeframe: exactly how you got in and out" },
];

type ChartProps = Parameters<typeof Chart>[0];

/** One of your own trades. In a guard: if the chart breaks, the rest of the page carries on. */
export function TradeReplayChart({
  trade,
  ...rest
}: Omit<ChartProps, "trade"> & { trade: ClosedTrade }) {
  const replay = useMemo(() => replayOf(trade), [trade]);
  return (
    <ChartGuard>
      <Chart trade={replay} {...rest} />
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
  /** Keep the same object between renders: a new one draws its lines again. */
  trade: ReplayTrade;
  /** Drawings captured at entry (empty when none were on the chart). */
  drawings: Drawing[];
  view: ViewId;
  /** The loaded candles (for "How the trade played out"), with their length in ms. */
  onCandles?: (candles: Candle[], barMs: number) => void;
  /** Smaller chart (day preview): shorter, without the image button. */
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tf = timeframesFor((trade.closedAt ?? trade.openedAt) - trade.openedAt)[view];
  const replay = useTradeCandles(trade, {
    interval: tf.api,
    barsBefore: BARS_BEFORE,
    opensOn: "entry",
  });
  const { bars: all, barMs, shown, known, status, entryAt, atEnd, playing } = replay;
  const {
    engine,
    status: chartStatus,
    getApis,
  } = useGivenChart(containerRef, {
    symbol: trade.symbol,
    interval: replay.interval || tf.api,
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
  useEffect(() => {
    if (all.length)
      onCandlesRef.current?.(
        all.map((b) => ({ time: b.time, high: b.high, low: b.low })),
        barMs,
      );
  }, [all, barMs]);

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
  const storyRef = useRef({ all, shown, trade });
  const redrawStory = useRef<() => void>(() => {});
  useEffect(() => {
    storyRef.current = { all, shown, trade };
    redrawStory.current();
  }, [all, shown, trade]);
  useEffect(() => {
    if (!engine) return;
    const palette = readPalette(containerRef.current!);
    const { chart, candles } = engine;
    redrawStory.current = candles.drawBehind((g, ratio) => {
      const { all: bars, shown: upTo, trade: t } = storyRef.current;
      paintTradeZones(g, ratio, { chart, candles, palette }, { trade: t, bars, shown: upTo });
    });
    return () => {
      redrawStory.current = () => {};
    };
  }, [engine]);

  const phase = {
    loading: "",
    before: "Before your entry",
    open: "Trade open",
    now: "Happening now",
    after: "After your exit",
  }[replay.phase];
  const stepped = replay.interval !== tf.api;

  async function saveImage() {
    const canvas = await engine?.picture();
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `jaguar-trade-${trade.symbol}-${view}.png`;
    link.click();
  }

  return (
    <div className={"flex flex-col"}>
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
          An older trade: smaller candles aren&apos;t kept this far back, so it shows{" "}
          {replay.interval} candles.
        </p>
      )}
      {/* Replay controls */}
      <div className="mt-2 flex items-center gap-1.5 text-[12px]">
        <button
          type="button"
          onClick={replay.togglePlay}
          disabled={!ready}
          className="bg-brand text-brand-foreground flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold disabled:opacity-40"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {playing ? "Pause" : shown > entryAt + 1 && !atEnd ? "Continue" : "Replay the trade"}
        </button>
        <IconButton label="Back to your entry" onClick={replay.toEntry}>
          <RotateCcw className="size-3.5" />
        </IconButton>
        <IconButton label="Show everything" onClick={replay.toEnd}>
          <SkipForward className="size-3.5" />
        </IconButton>
        <span
          className={cn(
            "ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium",
            replay.phase === "open" ? "bg-brand/15 text-brand-ink" : "bg-foreground/5 text-muted",
          )}
        >
          {phase}
        </span>
        <span className="text-muted ml-auto">{stepped ? replay.interval : tf.label} candles</span>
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
