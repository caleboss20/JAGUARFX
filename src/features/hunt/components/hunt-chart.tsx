"use client";
/**
 * A real chart of a Hunt moment: zoom and scroll like the Trade chart, with
 * the candles around your moment (fetched fresh, 200+ of them), your candle
 * marked, the swept level drawn, and a replay: Play reveals what happened
 * next candle by candle, like the journal's trade replay. Your drawings on
 * that market show too (hide them with one click).
 */
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { Eye, EyeOff, Pause, Play, RotateCcw, SkipForward, StepForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { intervalSpec } from "@/features/market/symbols";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
import { readPalette, withAlpha } from "@/features/trade/components/trade-chart";
import type { Drawing } from "@/features/trade/drawings-store";
import { cn } from "@/lib/utils";
import type { Bar, Direction } from "../hunt";

/** Candles fetched before and after the moment. */
const BEFORE = 200;
const AFTER = 80;
const REPLAY_MS = 350;

type Row = [number, string, string, string, string, string];

export function HuntChart({
  symbol,
  interval,
  time,
  fallback,
  direction,
  level,
  levels,
  startRevealed = false,
  drawings,
  className,
}: {
  symbol: string;
  interval: string;
  /** Open time (ms) of the moment's candle. */
  time: number;
  /** Candles to use if the fresh ones can't load. */
  fallback: Bar[];
  direction: Direction;
  /** The swept high / low. */
  level?: number;
  /** Entry, stop and target lines (a Hunt match's trade). */
  levels?: { entry?: number; stop?: number; target?: number };
  /** Show the candles after the moment straight away. */
  startRevealed?: boolean;
  /** Your drawings to show on the chart (read-only). */
  drawings?: Drawing[];
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [bars, setBars] = useState<Bar[] | null>(null);
  /** Index of the moment's candle in `bars`. */
  const at = bars
    ? Math.max(
        0,
        bars.findIndex((b) => b.t >= time),
      )
    : 0;
  /** Candles shown: up to and including this index. */
  const [shown, setShown] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const last = bars ? bars.length - 1 : 0;
  const cut = shown ?? (startRevealed ? last : at);
  const [hideDrawings, setHideDrawings] = useState(false);
  const getApis = useCallback(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    return chart && series ? { chart, series } : null;
  }, []);

  // ---- Fetch the candles around the moment ----
  const fallbackRef = useRef(fallback);
  useEffect(() => {
    const spec = intervalSpec(interval);
    const fallback = fallbackRef.current;
    let gone = false;
    const done = (b: Bar[]) => !gone && setBars(b.length ? b : fallback);
    if (!spec || spec.factor !== 1 || spec.months) {
      done(fallback);
      return;
    }
    const end = Math.min(Date.now(), time + AFTER * spec.ms);
    fetchKlines<Row>(klinesUrl(symbol, spec.api, { limit: BEFORE + AFTER, endTime: end }))
      .then((rows) => done(rows.map(([t, o, h, l, c]) => ({ t, o: +o, h: +h, l: +l, c: +c }))))
      .catch(() => done(fallback));
    return () => {
      gone = true;
    };
  }, [symbol, interval, time]);

  // ---- The chart (once) ----
  useEffect(() => {
    const el = boxRef.current;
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
    const series = chart.addSeries(CandlestickSeries, {
      upColor: p.profit,
      downColor: p.loss,
      wickUpColor: p.profit,
      wickDownColor: p.loss,
      borderVisible: false,
    });
    chartRef.current = chart;
    seriesRef.current = series;
    // Light / dark switch: repaint in the new colours.
    const observer = new MutationObserver(() => {
      const q = readPalette(el);
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: q.surface }, textColor: q.muted },
        grid: {
          vertLines: { color: withAlpha(q.foreground, 0.05) },
          horzLines: { color: withAlpha(q.foreground, 0.05) },
        },
      });
      series.applyOptions({
        upColor: q.profit,
        downColor: q.loss,
        wickUpColor: q.profit,
        wickDownColor: q.loss,
      });
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      chartRef.current = null;
      seriesRef.current = null;
      chart.remove();
    };
  }, []);

  // ---- Candles up to the cut, marker, lines ----
  const placedRef = useRef(false);
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    const el = boxRef.current;
    if (!series || !chart || !el || !bars) return;
    const p = readPalette(el);
    series.setData(
      bars.slice(0, cut + 1).map((b) => ({
        time: (b.t / 1000) as UTCTimestamp,
        open: b.o,
        high: b.h,
        low: b.l,
        close: b.c,
      })),
    );
    const markers = createSeriesMarkers(series, [
      {
        time: (bars[at].t / 1000) as UTCTimestamp,
        position: direction === "short" ? "aboveBar" : "belowBar",
        shape: direction === "short" ? "arrowDown" : "arrowUp",
        color: p.brand,
        text: "Your moment",
      },
    ]);
    const lines: IPriceLine[] = [];
    if (level !== undefined)
      lines.push(
        series.createPriceLine({
          price: level,
          color: p.brand,
          lineStyle: LineStyle.Dashed,
          lineWidth: 1,
          title: "Swept level",
        }),
      );
    const add = (price: number | undefined, title: string, color: string) =>
      price !== undefined &&
      lines.push(series.createPriceLine({ price, color, lineWidth: 1, title }));
    add(levels?.entry, "Entry", p.muted);
    add(levels?.stop, "Stop", p.loss);
    add(levels?.target, "Target", p.profit);
    if (!placedRef.current) {
      placedRef.current = true;
      chart.timeScale().setVisibleLogicalRange({ from: at - 60, to: at + 25 });
    }
    return () => {
      // On unmount the chart is already gone (its effect cleans up first).
      if (seriesRef.current !== series) return;
      markers.detach();
      lines.forEach((l) => series.removePriceLine(l));
    };
  }, [bars, cut, at, direction, level, levels]);

  // ---- Replay ----
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setShown((s) => {
        const next = (s ?? at) + 1;
        if (next >= last) setPlaying(false);
        return Math.min(next, last);
      });
    }, REPLAY_MS);
    return () => window.clearInterval(id);
  }, [playing, at, last]);

  const after = bars ? cut - at : 0;
  const canMore = bars !== null && cut < last;
  return (
    <div className={cn("flex flex-col", className)}>
      <div className="relative min-h-0 flex-1">
        <div ref={boxRef} className="absolute inset-0" />
        {drawings && drawings.length > 0 && (
          <DrawingLayer
            getApis={getApis}
            ready={bars !== null}
            symbol={symbol}
            snapshot={drawings}
            interval={interval}
            tool="cursor"
            onToolChange={() => {}}
            magnet={false}
            locked
            hidden={hideDrawings}
            selectedId={null}
            onSelect={() => {}}
          />
        )}
        {!bars && (
          <div className="bg-surface text-muted absolute inset-0 grid place-items-center text-[12px]">
            Loading the chart...
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Btn
          onClick={() => {
            if (!canMore) setShown(at);
            setPlaying((x) => !x);
          }}
          label={
            playing ? "Pause" : canMore ? "Play what happened next" : "Replay from your moment"
          }
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </Btn>
        <Btn
          onClick={() => setShown(Math.min(last, cut + 1))}
          label="One candle forward"
          disabled={!canMore}
        >
          <StepForward className="size-3.5" />
        </Btn>
        <Btn onClick={() => setShown(last)} label="Show it all" disabled={!canMore}>
          <SkipForward className="size-3.5" />
        </Btn>
        <Btn
          onClick={() => {
            setPlaying(false);
            setShown(at);
          }}
          label="Back to your moment"
        >
          <RotateCcw className="size-3.5" />
        </Btn>
        {drawings && drawings.length > 0 && (
          <Btn
            onClick={() => setHideDrawings((h) => !h)}
            label={hideDrawings ? "Show drawings" : "Hide drawings"}
            text
          >
            {hideDrawings ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </Btn>
        )}
        <span className="text-muted ml-auto text-[11.5px]">
          {after > 0 ? `${after} candle${after === 1 ? "" : "s"} after your moment · ` : ""}
          Drag left or right to move, scroll to zoom
        </span>
      </div>
    </div>
  );
}

function Btn({
  onClick,
  label,
  disabled,
  text,
  children,
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
  /** Show the label next to the icon. */
  text?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="border-border hover:bg-foreground/5 flex h-7 items-center gap-1.5 rounded-md border px-2 text-[12px] font-medium disabled:opacity-40"
    >
      {children}
      {text ? (
        <span>{label}</span>
      ) : label.startsWith("Play") || label === "Pause" || label.startsWith("Replay") ? (
        <span>{label === "Pause" ? "Pause" : "Play"}</span>
      ) : null}
    </button>
  );
}
