"use client";
/**
 * Drawings on top of the chart (TradingView-style), in an SVG overlay.
 *
 * Lightweight Charts has no drawing tools, so we draw our own:
 *   - points are stored as (time, price) and converted to pixels every render
 *     with the chart's own scales, so drawings follow zoom / scroll / timeframe;
 *   - times between or beyond candles are interpolated / extrapolated, so a
 *     line can reach into the future like on TradingView.
 *
 * Interaction:
 *   tool armed   click-click or click-and-drag to draw (horizontal line: one click),
 *                then the tool returns to the cursor and the new drawing is selected
 *   cursor       click a drawing to select it, drag it to move it, drag its round
 *                handles to reshape it, Delete / Backspace to remove it, Esc to deselect
 *   magnet       snaps points to the nearest candle's open / high / low / close
 *   lock / hide  drawings can't be edited / aren't shown
 */
import type { IChartApi, ISeriesApi, Logical } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { formatQuote } from "@/lib/format";
import {
  getDrawings,
  newDrawingId,
  useDrawings,
  type Drawing,
  type DrawingPoint,
  type DrawingType,
} from "../drawings-store";

export type DrawTool = "cursor" | DrawingType;

/** TradingView's default drawing blue: reads well on candles in light and dark. */
const COLOR = "#2962ff";

type Apis = { chart: IChartApi; series: ISeriesApi<"Candlestick"> };
type Bar = { time: number; open: number; high: number; low: number; close: number };
type Drag = { id: string; mode: "move" | "a" | "b"; start: DrawingPoint; orig: Drawing };

export function DrawingLayer({
  getApis,
  ready,
  symbol,
  tool,
  onToolChange,
  magnet,
  locked,
  hidden,
  selectedId,
  onSelect,
}: {
  getApis: () => Apis | null;
  ready: boolean;
  symbol: string;
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
  magnet: boolean;
  locked: boolean;
  hidden: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [drawings, setDrawings] = useDrawings(symbol);
  const [draft, setDraftState] = useState<Drawing | null>(null);
  // The in-progress shape also lives in a ref: pointer events can arrive faster
  // than React re-renders, and handlers must always see the latest version.
  const draftRef = useRef<Drawing | null>(null);
  const setDraft = (d: Drawing | null) => {
    draftRef.current = d;
    setDraftState(d);
  };
  /** A drawing being moved / reshaped (shown live, saved on release). */
  const [editing, setEditing] = useState<Drawing | null>(null);
  const [, setVersion] = useState(0); // bump = re-render with fresh pixel positions
  const rootRef = useRef<HTMLDivElement>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);

  // ---- Re-render when the view changes (zoom, scroll, resize, new prices) ----
  useEffect(() => {
    const apis = getApis();
    if (!apis || !ready) return;
    const bump = () => setVersion((v) => v + 1);
    const ts = apis.chart.timeScale();
    ts.subscribeVisibleLogicalRangeChange(bump);
    apis.chart.subscribeCrosshairMove(bump);
    const ro = new ResizeObserver(bump);
    if (rootRef.current) ro.observe(rootRef.current);
    const id = window.setInterval(bump, 1000); // price scale autoscale has no event
    bump();
    return () => {
      ts.unsubscribeVisibleLogicalRangeChange(bump);
      apis.chart.unsubscribeCrosshairMove(bump);
      ro.disconnect();
      window.clearInterval(id);
    };
  }, [getApis, ready]);

  // ---- Clicking empty chart space deselects ----
  useEffect(() => {
    const apis = getApis();
    if (!apis || !ready) return;
    const onClick = () => onSelect(null);
    apis.chart.subscribeClick(onClick);
    return () => apis.chart.unsubscribeClick(onClick);
  }, [getApis, ready, onSelect]);

  // ---- Keyboard: Delete removes the selected drawing, Esc cancels / deselects ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, select");
      if (typing) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId && !locked) {
        e.preventDefault();
        setDrawings(getDrawings(symbol).filter((d) => d.id !== selectedId));
        onSelect(null);
      } else if (e.key === "Escape") {
        setDraft(null);
        onSelect(null);
        if (tool !== "cursor") onToolChange("cursor");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [symbol, selectedId, locked, tool, onSelect, onToolChange, setDrawings]);

  const apis = ready ? getApis() : null;
  if (!apis || hidden)
    return <div ref={rootRef} className="pointer-events-none absolute inset-0" />;
  const { chart, series } = apis;
  const bars = series.data() as unknown as Bar[];
  const n = bars.length;
  const step = n > 1 ? bars[n - 1].time - bars[n - 2].time : 60;
  const ts = chart.timeScale();
  const width = ts.width();

  // ---- time <-> x (interpolating between candles, extrapolating beyond them) ----
  const toLogical = (t: number) => {
    if (!n) return 0;
    if (t <= bars[0].time) return (t - bars[0].time) / step;
    if (t >= bars[n - 1].time) return n - 1 + (t - bars[n - 1].time) / step;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].time <= t) lo = mid;
      else hi = mid;
    }
    return lo + (t - bars[lo].time) / (bars[hi].time - bars[lo].time);
  };
  const timeToX = (t: number) => ts.logicalToCoordinate(toLogical(t) as Logical);
  const xToTime = (x: number) => {
    const l = ts.coordinateToLogical(x);
    if (l === null || !n) return null;
    const i = Math.floor(l);
    if (i < 0) return bars[0].time + l * step;
    if (i >= n - 1) return bars[n - 1].time + (l - (n - 1)) * step;
    return bars[i].time + (l - i) * (bars[i + 1].time - bars[i].time);
  };
  const xy = (p: DrawingPoint) => ({ x: timeToX(p.time), y: series.priceToCoordinate(p.price) });

  /** Pointer position -> chart point (snapped to a candle's OHLC with the magnet on). */
  function pointFrom(e: { clientX: number; clientY: number }, snap = magnet): DrawingPoint | null {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const time = xToTime(x);
    const price = series.coordinateToPrice(y);
    if (time === null || price === null) return null;
    if (snap && n) {
      const l = ts.coordinateToLogical(x);
      const bar = l === null ? undefined : bars[Math.min(n - 1, Math.max(0, Math.round(l)))];
      if (bar) {
        const nearest = [bar.open, bar.high, bar.low, bar.close].reduce((best, v) =>
          Math.abs(v - price) < Math.abs(best - price) ? v : best,
        );
        const ny = series.priceToCoordinate(nearest);
        if (ny !== null && Math.abs(ny - y) < 30) return { time: bar.time, price: nearest };
      }
    }
    return { time, price };
  }

  function add(d: Drawing) {
    setDrawings([...getDrawings(symbol), d]); // latest saved list, never a stale copy
    onSelect(d.id);
    onToolChange("cursor");
  }

  // ---- Drawing with a tool armed ----
  function onDown(e: React.PointerEvent) {
    if (tool === "cursor") return;
    e.preventDefault();
    const pt = pointFrom(e);
    if (!pt) return;
    downAt.current = { x: e.clientX, y: e.clientY };
    if (tool === "hline") return add({ id: newDrawingId(), type: "hline", a: pt });
    const current = draftRef.current;
    if (current && current.type === tool && "b" in current) {
      // second click of click-click drawing
      setDraft(null);
      return add({ ...current, b: pt });
    }
    setDraft({ id: newDrawingId(), type: tool, a: pt, b: pt } as Drawing);
  }
  function onMove(e: React.PointerEvent) {
    const current = draftRef.current;
    if (!current) return;
    const pt = pointFrom(e);
    if (pt) setDraft({ ...current, b: pt } as Drawing);
  }
  function onUp(e: React.PointerEvent) {
    const start = downAt.current;
    const draft = draftRef.current;
    if (!draft || !start || !("b" in draft)) return;
    // Dragged far enough: finish now (otherwise wait for a second click).
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
      setDraft(null);
      add(draft);
    }
  }

  // ---- Selecting / moving / reshaping with the cursor ----
  function startDrag(e: React.PointerEvent, d: Drawing, mode: Drag["mode"]) {
    e.stopPropagation();
    e.preventDefault();
    onSelect(d.id);
    if (locked) return;
    const start = pointFrom(e, false);
    if (!start) return;
    const drag: Drag = { id: d.id, mode, start, orig: d };
    chart.applyOptions({ handleScroll: false, handleScale: false });
    let latest: Drawing = d;

    const move = (ev: PointerEvent) => {
      const pt = pointFrom(ev, mode !== "move" && magnet);
      if (!pt) return;
      const dt = pt.time - drag.start.time;
      const dp = pt.price - drag.start.price;
      const shift = (p: DrawingPoint) => ({ time: p.time + dt, price: p.price + dp });
      const o = drag.orig;
      if (mode === "move") {
        latest =
          o.type === "hline"
            ? { ...o, a: { ...o.a, price: o.a.price + dp } }
            : { ...o, a: shift(o.a), b: shift(o.b) };
      } else if (o.type !== "hline") {
        latest = { ...o, [mode]: pt };
      }
      setEditing(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      chart.applyOptions({ handleScroll: true, handleScale: true });
      setEditing(null);
      if (latest !== d) setDrawings(getDrawings(symbol).map((x) => (x.id === d.id ? latest : x)));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const shapes = [
    ...drawings.map((d) => (editing?.id === d.id ? editing : d)),
    ...(draft ? [draft] : []),
  ];
  const interactive = tool === "cursor" && !locked;
  const hit = interactive ? "stroke" : "none";

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-[5]"
      style={{
        pointerEvents: tool === "cursor" ? "none" : "auto",
        cursor: tool === "cursor" ? undefined : "crosshair",
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden">
        <defs>
          <clipPath id="pane">
            <rect x="0" y="0" width={width} height="100%" />
          </clipPath>
        </defs>
        <g clipPath="url(#pane)">
          {shapes.map((d) => {
            const selected = d.id === selectedId || d.id === draft?.id;
            const a = xy(d.a);
            if (a.y === null) return null;

            if (d.type === "hline") {
              return (
                <g key={d.id}>
                  <line
                    x1={0}
                    x2={width}
                    y1={a.y}
                    y2={a.y}
                    stroke={COLOR}
                    strokeWidth={selected ? 2 : 1.5}
                  />
                  <line
                    x1={0}
                    x2={width}
                    y1={a.y}
                    y2={a.y}
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: hit, cursor: interactive ? "ns-resize" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  <g transform={`translate(${width - 4}, ${a.y})`}>
                    <rect x={-64} y={-9} width={64} height={18} rx={3} fill={COLOR} />
                    <text
                      x={-32}
                      y={4}
                      textAnchor="middle"
                      fontSize={11}
                      fill="#fff"
                      className="tabular"
                    >
                      {formatQuote(d.a.price)}
                    </text>
                  </g>
                </g>
              );
            }

            const b = xy(d.b);
            if (a.x === null || b.x === null || b.y === null) return null;
            const handles = selected && interactive && (
              <>
                <Handle x={a.x} y={a.y} onDown={(e) => startDrag(e, d, "a")} />
                <Handle x={b.x} y={b.y} onDown={(e) => startDrag(e, d, "b")} />
              </>
            );

            if (d.type === "trend") {
              return (
                <g key={d.id}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={COLOR}
                    strokeWidth={selected ? 2 : 1.5}
                  />
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {handles}
                </g>
              );
            }

            // rectangle
            const x = Math.min(a.x, b.x);
            const y = Math.min(a.y, b.y);
            return (
              <g key={d.id}>
                <rect
                  x={x}
                  y={y}
                  width={Math.abs(b.x - a.x)}
                  height={Math.abs(b.y - a.y)}
                  fill={COLOR}
                  fillOpacity={0.1}
                  stroke={COLOR}
                  strokeWidth={selected ? 2 : 1.5}
                  style={{
                    pointerEvents: interactive ? "all" : "none",
                    cursor: interactive ? "move" : undefined,
                  }}
                  onPointerDown={(e) => startDrag(e, d, "move")}
                />
                {handles}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function Handle({
  x,
  y,
  onDown,
}: {
  x: number;
  y: number;
  onDown: (e: React.PointerEvent) => void;
}) {
  return (
    <circle
      cx={x}
      cy={y}
      r={5}
      fill="#fff"
      stroke={COLOR}
      strokeWidth={2}
      style={{ pointerEvents: "all", cursor: "grab" }}
      onPointerDown={onDown}
    />
  );
}
