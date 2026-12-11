"use client";
/**
 * A real chart of a Hunt moment: zoom and scroll like the Trade chart, with
 * the candles around your moment (fetched fresh, 200+ of them), your candle
 * marked, the swept level drawn, and a replay: Play reveals what happened
 * next candle by candle, like the journal's trade replay. Your drawings on
 * that market show too (hide them with one click).
 */
import { Eye, EyeOff, Pause, Play, RotateCcw, SkipForward, StepForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartGuard } from "@/features/charting/chart-guard";
import { readPalette } from "@/features/charting/chart-palette";
import { useGivenChart } from "@/features/charting/use-given-chart";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { intervalSpec } from "@/features/market/symbols";
import { DrawingLayer } from "@/features/trade/components/drawing-layer";
import type { Drawing } from "@/features/trade/drawings-store";
import { cn } from "@/lib/utils";
import type { Bar, Direction } from "../hunt";

/** Candles fetched before and after the moment. */
const BEFORE = 200;
const AFTER = 80;
const REPLAY_MS = 350;

type Row = [number, string, string, string, string, string];

/** In a guard: if the chart breaks, the rest of the page carries on. */
export function HuntChart(props: Parameters<typeof Chart>[0]) {
  return (
    <ChartGuard>
      <Chart {...props} />
    </ChartGuard>
  );
}

function Chart({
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
  const vbars = useMemo(
    () =>
      bars?.map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 0 })) ??
      null,
    [bars],
  );
  const { engine, status, getApis } = useGivenChart(boxRef, {
    symbol,
    interval,
    bars: vbars,
    shown: cut + 1,
    view: (_, first) => (first ? { from: at - 60, to: at + 25 } : null),
    drawings,
    hideDrawings,
  });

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

  // ---- Your candle marked, and the lines ----
  useEffect(() => {
    const el = boxRef.current;
    if (!engine || !el || !bars) return;
    const p = readPalette(el);
    engine.setMarkers([
      {
        time: bars[at].t / 1000,
        position: direction === "short" ? "aboveBar" : "belowBar",
        shape: direction === "short" ? "arrowDown" : "arrowUp",
        color: p.brand,
        text: "Your moment",
      },
    ]);
    const add = (price: number | undefined, title: string, color: string, dashed = false) =>
      price === undefined ? [] : [engine.candles.createPriceLine({ price, color, title, dashed })];
    const lines = [
      ...add(level, "Swept level", p.brand, true),
      ...add(levels?.entry, "Entry", p.muted),
      ...add(levels?.stop, "Stop", p.loss),
      ...add(levels?.target, "Target", p.profit),
    ];
    return () => lines.forEach((l) => engine.candles.removePriceLine(l));
  }, [engine, bars, at, direction, level, levels]);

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
            ready={status === "ready"}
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
        {status !== "ready" && (
          <div className="bg-surface text-muted absolute inset-0 grid place-items-center text-[12px]">
            {status === "error"
              ? "The chart couldn't load. Reload the page to try again."
              : "Loading the chart..."}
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
