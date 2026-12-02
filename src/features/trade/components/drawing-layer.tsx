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
import { useCallback, useEffect, useRef, useState } from "react";
import { formatQuote } from "@/lib/format";
import {
  getDrawings,
  newDrawingId,
  useDrawings,
  type Drawing,
  type DrawingPoint,
  type DrawingType,
} from "../drawings-store";

/** "measure" is the temporary ruler (not saved), the others are saved drawings. */
export type DrawTool = "cursor" | "eraser" | "measure" | DrawingType;

/** TradingView's default drawing blue: reads well on candles in light and dark. */
const COLOR = "#2962ff";
/** TradingView's position-tool colours (teal target, red stop) and their soft zone fills. */
const TV_PROFIT = "#089981";
/** TradingView's default Fibonacci levels and colours. */
const FIB_LEVELS = [
  { level: 0, color: "#787b86" },
  { level: 0.236, color: "#f23645" },
  { level: 0.382, color: "#ff9800" },
  { level: 0.5, color: "#4caf50" },
  { level: 0.618, color: "#089981" },
  { level: 0.786, color: "#00bcd4" },
  { level: 1, color: "#787b86" },
  { level: 1.618, color: "#2962ff" },
];
const TV_LOSS = "#f23645";
const TV_PROFIT_FILL = "rgba(8, 153, 129, 0.2)";
const TV_LOSS_FILL = "rgba(242, 54, 69, 0.2)";

type Apis = { chart: IChartApi; series: ISeriesApi<"Candlestick"> };
type Bar = { time: number; open: number; high: number; low: number; close: number };
type Drag = {
  id: string;
  mode: "move" | "a" | "b" | "tp" | "sl";
  start: DrawingPoint;
  orig: Drawing;
};

/** Levels of a position box, handed to the order panel ("Use in order"). */
export type BoxLevels = {
  side: "buy" | "sell";
  entry: number;
  stopLoss: number;
  takeProfit: number;
};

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
  onUseLevels,
  riskAmount = 50,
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
  /** "Use in order": copy a position box's entry / stop / target to the order panel. */
  onUseLevels?: (levels: BoxLevels) => void;
  /** $ risked per trade (balance x risk %), for the box's Qty / Amount / Open PnL. */
  riskAmount?: number;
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
  const [hovered, setHovered] = useState<string | null>(null);
  /** The text note being typed / edited (inline editor over the chart). */
  const [textEdit, setTextEdit] = useState<{ id: string; value: string } | null>(null);
  /** The ruler: temporary, shown until the next click or Esc (like TradingView). */
  const [measure, setMeasureState] = useState<{
    a: DrawingPoint;
    b: DrawingPoint;
    done: boolean;
  } | null>(null);
  const measureRef = useRef<typeof measure>(null);
  const setMeasure = useCallback((m: typeof measure) => {
    measureRef.current = m;
    setMeasureState(m);
  }, []);
  /** Container size (kept in state: refs must not be read while rendering). */
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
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
    const ro = new ResizeObserver(() => {
      const el = rootRef.current;
      if (el) setBoxSize({ w: el.clientWidth, h: el.clientHeight });
      bump();
    });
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
    const onClick = () => {
      onSelect(null);
      if (measureRef.current?.done) setMeasure(null); // next click clears the ruler
    };
    apis.chart.subscribeClick(onClick);
    return () => apis.chart.unsubscribeClick(onClick);
  }, [getApis, ready, onSelect, setMeasure]);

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
        setMeasure(null);
        onSelect(null);
        if (tool !== "cursor") onToolChange("cursor");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [symbol, selectedId, locked, tool, onSelect, onToolChange, setDrawings, setMeasure]);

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
    if (tool === "measure") {
      const m = measureRef.current;
      if (m && !m.done) {
        // second click finishes the measurement
        setMeasure({ ...m, b: pt, done: true });
        onToolChange("cursor");
      } else {
        setMeasure({ a: pt, b: pt, done: false });
      }
      return;
    }
    if (tool === "hline") return add({ id: newDrawingId(), type: "hline", a: pt });
    if (tool === "text") {
      // Place an empty note and open the editor right there.
      const note: Drawing = { id: newDrawingId(), type: "text", a: pt, text: "" };
      add(note);
      setTextEdit({ id: note.id, value: "" });
      return;
    }
    if (tool === "long" || tool === "short") {
      // One click places the box: stop ~8% of the visible price range away,
      // target twice as far (1:2), 20 candles wide. Then drag to adjust.
      const h = rootRef.current?.clientHeight ?? 400;
      const top = series.coordinateToPrice(0);
      const bottom = series.coordinateToPrice(h);
      const risk =
        top !== null && bottom !== null ? Math.abs(top - bottom) * 0.08 : pt.price * 0.01;
      const dir = tool === "long" ? 1 : -1;
      return add({
        id: newDrawingId(),
        type: tool,
        a: pt,
        b: { time: pt.time + step * 20, price: pt.price },
        sl: pt.price - dir * risk,
        tp: pt.price + dir * risk * 2,
      });
    }
    const current = draftRef.current;
    if (current && current.type === tool && "b" in current) {
      // second click of click-click drawing
      setDraft(null);
      return add({ ...current, b: pt });
    }
    setDraft({ id: newDrawingId(), type: tool, a: pt, b: pt } as Drawing);
  }
  function onMove(e: React.PointerEvent) {
    const m = measureRef.current;
    if (tool === "measure" && m && !m.done) {
      const pt = pointFrom(e);
      if (pt) setMeasure({ ...m, b: pt });
      return;
    }
    const current = draftRef.current;
    if (!current) return;
    const pt = pointFrom(e);
    if (pt) setDraft({ ...current, b: pt } as Drawing);
  }
  function onUp(e: React.PointerEvent) {
    const start = downAt.current;
    const m = measureRef.current;
    if (tool === "measure" && m && !m.done && start) {
      // dragged: finish on release (otherwise wait for a second click)
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
        setMeasure({ ...m, done: true });
        onToolChange("cursor");
      }
      return;
    }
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
    if (tool === "eraser") {
      // Eraser: clicking a drawing deletes it.
      setDrawings(getDrawings(symbol).filter((x) => x.id !== d.id));
      onSelect(null);
      return;
    }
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
      if (o.type === "long" || o.type === "short") {
        const long = o.type === "long";
        if (mode === "move") {
          latest = { ...o, a: shift(o.a), b: shift(o.b), sl: o.sl + dp, tp: o.tp + dp };
        } else if (mode === "a") {
          // Entry: move the price (stop / target keep their distance) and the start time.
          const d = pt.price - o.a.price;
          latest = { ...o, a: pt, b: { ...o.b, price: pt.price }, sl: o.sl + d, tp: o.tp + d };
        } else if (mode === "b" && pt.time > o.a.time) {
          latest = { ...o, b: { time: pt.time, price: o.a.price } };
        } else if (mode === "tp" && (long ? pt.price > o.a.price : pt.price < o.a.price)) {
          latest = { ...o, tp: pt.price };
        } else if (mode === "sl" && (long ? pt.price < o.a.price : pt.price > o.a.price)) {
          latest = { ...o, sl: pt.price };
        }
      } else if (mode === "move") {
        latest =
          o.type === "hline"
            ? { ...o, a: { ...o.a, price: o.a.price + dp } }
            : o.type === "text"
              ? { ...o, a: shift(o.a) }
              : { ...o, a: shift(o.a), b: shift(o.b) };
      } else if (o.type !== "hline" && o.type !== "text" && (mode === "a" || mode === "b")) {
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

  /** The ruler: box from start to end, arrows, and a change / bars / time label. */
  function renderMeasure(m: { a: DrawingPoint; b: DrawingPoint }) {
    const pa = xy(m.a);
    const pb = xy(m.b);
    if (pa.x === null || pa.y === null || pb.x === null || pb.y === null) return null;
    const up = m.b.price >= m.a.price;
    const color = up ? COLOR : TV_LOSS;
    const change = m.b.price - m.a.price;
    const pctChange = (change / m.a.price) * 100;
    const bars = Math.round(Math.abs(toLogical(m.b.time) - toLogical(m.a.time)));
    const secs = Math.abs(m.b.time - m.a.time);
    const d = Math.floor(secs / 86_400);
    const h = Math.floor((secs % 86_400) / 3600);
    const min = Math.floor((secs % 3600) / 60);
    const span = [d && `${d}d`, h && `${h}h`, (min || (!d && !h)) && `${min}m`]
      .filter(Boolean)
      .join(" ");
    const x = Math.min(pa.x, pb.x);
    const y = Math.min(pa.y, pb.y);
    const w = Math.abs(pb.x - pa.x);
    const hgt = Math.abs(pb.y - pa.y);
    const midX = (pa.x + pb.x) / 2;
    const midY = (pa.y + pb.y) / 2;
    const lines = [
      `${change >= 0 ? "+" : "−"}${formatQuote(Math.abs(change))} (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%)`,
      `${bars} bars, ${span}`,
    ];
    const lw = Math.max(...lines.map((l) => l.length)) * 6.6 + 18;
    const labelY = up ? y - 46 : y + hgt + 8;
    const arrow = (x1: number, y1: number, x2: number, y2: number) => {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = (o: number) => `${x2 - 7 * Math.cos(ang + o)},${y2 - 7 * Math.sin(ang + o)}`;
      return (
        <g>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} />
          <polyline
            points={`${head(0.45)} ${x2},${y2} ${head(-0.45)}`}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
          />
        </g>
      );
    };
    return (
      <g style={{ pointerEvents: "none" }}>
        <rect x={x} y={y} width={w} height={hgt} fill={color} fillOpacity={0.15} />
        {hgt > 12 && arrow(midX, pa.y, midX, pb.y)}
        {w > 12 && arrow(pa.x, midY, pb.x, midY)}
        <g transform={`translate(${midX}, ${labelY})`}>
          <rect x={-lw / 2} y={0} width={lw} height={38} rx={3} fill={color} />
          {lines.map((l, i) => (
            <text
              key={i}
              x={0}
              y={16 + i * 15}
              textAnchor="middle"
              fontSize={11.5}
              fontWeight={500}
              fill="#fff"
              className="tabular"
            >
              {l}
            </text>
          ))}
        </g>
      </g>
    );
  }

  const shapes = [
    ...drawings.map((d) => (editing?.id === d.id ? editing : d)),
    ...(draft ? [draft] : []),
  ];
  // Drawings react to the pointer with the cursor (select / move) and the eraser (delete).
  const interactive = (tool === "cursor" || tool === "eraser") && !locked;
  const hit = interactive ? "stroke" : "none";

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-[5]"
      style={{
        pointerEvents: tool === "cursor" || tool === "eraser" ? "none" : "auto",
        cursor: tool === "cursor" || tool === "eraser" ? undefined : "crosshair",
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

            if (d.type === "text") {
              if (textEdit?.id === d.id || a.x === null) return null; // the editor shows instead
              const tw = Math.max(20, d.text.length * 7.6);
              return (
                <g key={d.id}>
                  {selected && (
                    <rect
                      x={a.x - 4}
                      y={a.y - 15}
                      width={tw + 8}
                      height={22}
                      rx={3}
                      fill={COLOR}
                      fillOpacity={0.08}
                      stroke={COLOR}
                      strokeWidth={1}
                    />
                  )}
                  <text
                    x={a.x}
                    y={a.y}
                    fontSize={13}
                    fontWeight={500}
                    fill={COLOR}
                    style={{ pointerEvents: "none" }}
                  >
                    {d.text}
                  </text>
                  <rect
                    x={a.x - 4}
                    y={a.y - 15}
                    width={tw + 8}
                    height={22}
                    fill="transparent"
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                    onDoubleClick={() => !locked && setTextEdit({ id: d.id, value: d.text })}
                  />
                </g>
              );
            }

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

            if (d.type === "long" || d.type === "short") {
              // TradingView position tool: soft teal target zone, soft pink stop
              // zone, a darker band from entry to the live price, and (while
              // hovered / selected) Target, Stop and Open PnL tags with real sizing.
              const yTp = series.priceToCoordinate(d.tp);
              const ySl = series.priceToCoordinate(d.sl);
              if (yTp === null || ySl === null) return null;
              const ay: number = a.y; // narrowed for the helpers below
              const x1 = Math.min(a.x, b.x);
              const w = Math.max(4, Math.abs(b.x - a.x));
              const long = d.type === "long";
              const entry = d.a.price;
              const tpDist = Math.abs(d.tp - entry);
              const slDist = Math.abs(entry - d.sl);
              const qty = slDist > 0 ? riskAmount / slDist : 0;
              const live = n ? bars[n - 1].close : entry;
              const openPnl = qty * (live - entry) * (long ? 1 : -1);
              const yLive = series.priceToCoordinate(live);
              const rr = slDist > 0 ? tpDist / slDist : 0;
              const showTags = selected || hovered === d.id;
              const tpAbove = yTp < ay;
              const money = (v: number) =>
                v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
              const zone = (y: number, fill: string) => (
                <rect
                  x={x1}
                  y={Math.min(ay, y)}
                  width={w}
                  height={Math.abs(y - ay)}
                  fill={fill}
                  style={{
                    pointerEvents: interactive ? "all" : "none",
                    cursor: interactive ? "move" : undefined,
                  }}
                  onPointerEnter={() => setHovered(d.id)}
                  onPointerLeave={() => setHovered((h) => (h === d.id ? null : h))}
                  onPointerDown={(e) => startDrag(e, d, "move")}
                />
              );
              const tag = (y: number, fill: string, lines: string[]) => {
                const tw = Math.max(...lines.map((l) => l.length)) * 6.3 + 16;
                const th = lines.length * 15 + 6;
                return (
                  <g transform={`translate(${x1 + w / 2}, ${y})`} style={{ pointerEvents: "none" }}>
                    <rect x={-tw / 2} y={-th / 2} width={tw} height={th} rx={3} fill={fill} />
                    {lines.map((l, i) => (
                      <text
                        key={i}
                        x={0}
                        y={-th / 2 + 15 + i * 15 - 1}
                        textAnchor="middle"
                        fontSize={11.5}
                        fontWeight={500}
                        fill="#fff"
                        className="tabular"
                      >
                        {l}
                      </text>
                    ))}
                  </g>
                );
              };
              return (
                <g key={d.id}>
                  {zone(yTp, TV_PROFIT_FILL)}
                  {zone(ySl, TV_LOSS_FILL)}
                  {/* live band: entry -> current price, in the colour of the open result */}
                  {yLive !== null && (
                    <rect
                      x={x1}
                      y={Math.min(ay, yLive)}
                      width={w}
                      height={Math.abs(yLive - ay)}
                      fill={openPnl >= 0 ? TV_PROFIT_FILL : TV_LOSS_FILL}
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  {showTags && (
                    <>
                      {tag(tpAbove ? Math.min(yTp, ay) - 16 : Math.max(yTp, ay) + 16, TV_PROFIT, [
                        `Target: ${money(tpDist)} (${((tpDist / entry) * 100).toFixed(3)}%), Amount: ${money(qty * tpDist)}`,
                      ])}
                      {tag(tpAbove ? Math.max(ySl, ay) + 16 : Math.min(ySl, ay) - 16, TV_LOSS, [
                        `Stop: ${money(slDist)} (${((slDist / entry) * 100).toFixed(3)}%), Amount: ${money(qty * slDist)}`,
                      ])}
                      {tag(ay + (tpAbove ? 22 : -22), openPnl >= 0 ? TV_PROFIT : TV_LOSS, [
                        `Open PnL: ${money(openPnl)}, Qty: ${Number(qty.toPrecision(3))}`,
                        `Risk/reward ratio: ${rr.toFixed(2)}`,
                      ])}
                    </>
                  )}
                  {selected && interactive && (
                    <>
                      <Handle x={a.x} y={yTp} onDown={(e) => startDrag(e, d, "tp")} />
                      <Handle x={a.x} y={ySl} onDown={(e) => startDrag(e, d, "sl")} />
                      <Handle x={a.x} y={ay} onDown={(e) => startDrag(e, d, "a")} />
                      <Handle x={b.x} y={ay} onDown={(e) => startDrag(e, d, "b")} />
                    </>
                  )}
                </g>
              );
            }
            const handles = selected && interactive && (
              <>
                <Handle x={a.x} y={a.y} onDown={(e) => startDrag(e, d, "a")} />
                <Handle x={b.x} y={b.y} onDown={(e) => startDrag(e, d, "b")} />
              </>
            );

            if (d.type === "zone") {
              // Supply / demand zone: soft grey box, no border, extends right
              // so the zone stays in view as new candles print.
              const x1 = Math.min(a.x, b.x);
              const y1 = Math.min(a.y, b.y);
              const zh = Math.abs(b.y - a.y);
              return (
                <g key={d.id}>
                  <rect
                    x={x1}
                    y={y1}
                    width={Math.max(4, width - x1)}
                    height={zh}
                    fill="#787b86"
                    fillOpacity={selected ? 0.3 : 0.22}
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {selected && (
                    <rect
                      x={x1}
                      y={y1}
                      width={Math.max(4, width - x1)}
                      height={zh}
                      fill="none"
                      stroke={COLOR}
                      strokeWidth={1}
                      strokeDasharray="4 3"
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  {handles}
                </g>
              );
            }

            if (d.type === "pd") {
              // Premium / discount: top half = premium, bottom half = discount,
              // solid line at the 50% equilibrium.
              const x1 = Math.min(a.x, b.x);
              const x2 = Math.max(a.x, b.x);
              const hi = Math.max(d.a.price, d.b.price);
              const lo = Math.min(d.a.price, d.b.price);
              const mid = (hi + lo) / 2;
              const yHi = series.priceToCoordinate(hi);
              const yLo = series.priceToCoordinate(lo);
              const yMid = series.priceToCoordinate(mid);
              if (yHi === null || yLo === null || yMid === null) return null;
              const label = (y: number, text: string, color: string) => (
                <text
                  x={x1 + 6}
                  y={y}
                  fontSize={11}
                  fontWeight={600}
                  fill={color}
                  style={{ pointerEvents: "none" }}
                  className="tabular"
                >
                  {text}
                </text>
              );
              const half = (y: number, h: number, fill: string, opacity: number) => (
                <rect
                  x={x1}
                  y={y}
                  width={x2 - x1}
                  height={h}
                  fill={fill}
                  fillOpacity={opacity}
                  style={{
                    pointerEvents: interactive ? "all" : "none",
                    cursor: interactive ? "move" : undefined,
                  }}
                  onPointerDown={(e) => startDrag(e, d, "move")}
                />
              );
              return (
                <g key={d.id}>
                  {/* like smart-money traders draw it: pale blue premium, light grey discount */}
                  {half(yHi, yMid - yHi, COLOR, 0.07)}
                  {half(yMid, yLo - yMid, "#787b86", 0.13)}
                  <line x1={x1} x2={x2} y1={yMid} y2={yMid} stroke="#787b86" strokeWidth={1.25} />
                  {selected && (
                    <rect
                      x={x1}
                      y={yHi}
                      width={x2 - x1}
                      height={yLo - yHi}
                      fill="none"
                      stroke={COLOR}
                      strokeWidth={1}
                      strokeDasharray="4 3"
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  {label(yHi + 14, "Premium", "#787b86")}
                  {label(yMid - 5, `50% (${formatQuote(mid)})`, "#787b86")}
                  {label(yLo - 6, "Discount", "#787b86")}
                  {handles}
                </g>
              );
            }

            if (d.type === "fib") {
              // TradingView's Fibonacci retracement: level 0 at the end point,
              // level 1 at the start, coloured lines with soft bands between them.
              const x1 = Math.min(a.x, b.x);
              const x2 = Math.max(a.x, b.x);
              const levelY = FIB_LEVELS.map((l) => ({
                ...l,
                price: d.b.price + (d.a.price - d.b.price) * l.level,
              })).map((l) => ({ ...l, y: series.priceToCoordinate(l.price) }));
              return (
                <g key={d.id}>
                  {levelY.slice(0, -1).map((l, i) => {
                    const next = levelY[i + 1];
                    if (l.y === null || next.y === null) return null;
                    return (
                      <rect
                        key={`band-${l.level}`}
                        x={x1}
                        y={Math.min(l.y, next.y)}
                        width={x2 - x1}
                        height={Math.abs(next.y - l.y)}
                        fill={next.color}
                        fillOpacity={0.12}
                        style={{
                          pointerEvents: interactive ? "all" : "none",
                          cursor: interactive ? "move" : undefined,
                        }}
                        onPointerDown={(e) => startDrag(e, d, "move")}
                      />
                    );
                  })}
                  {levelY.map((l) =>
                    l.y === null ? null : (
                      <g key={`lvl-${l.level}`} style={{ pointerEvents: "none" }}>
                        <line x1={x1} x2={x2} y1={l.y} y2={l.y} stroke={l.color} strokeWidth={1} />
                        <text
                          x={x1 - 4}
                          y={l.y + 4}
                          textAnchor="end"
                          fontSize={10.5}
                          fill={l.color}
                          className="tabular"
                        >
                          {l.level} ({formatQuote(l.price)})
                        </text>
                      </g>
                    ),
                  )}
                  {/* dashed trend line joining the two points */}
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#787b86"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                    style={{ pointerEvents: "none" }}
                  />
                  {handles}
                </g>
              );
            }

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
          {measure && renderMeasure(measure)}
        </g>
        {(() => {
          const box = shapes.find(
            (d) => d.id === selectedId && (d.type === "long" || d.type === "short"),
          );
          if (!box || (box.type !== "long" && box.type !== "short")) return null;
          const yTp = series.priceToCoordinate(box.tp);
          const ySl = series.priceToCoordinate(box.sl);
          const yE = series.priceToCoordinate(box.a.price);
          const xa = timeToX(box.a.time);
          const xb = timeToX(box.b.time);
          if (yTp === null || ySl === null || yE === null || xa === null || xb === null)
            return null;
          const full = boxSize.w || width + 70;
          const paneH = (boxSize.h || 400) - ts.height();
          const axisW = full - width;
          const priceTag = (y: number, fill: string, v: number) => (
            <g transform={`translate(${width}, ${y})`}>
              <rect x={0} y={-9} width={axisW} height={18} fill={fill} />
              <text x={6} y={4} fontSize={11} fill="#fff" className="tabular">
                {formatQuote(v)}
              </text>
            </g>
          );
          const date = (t: number) =>
            new Date(t * 1000).toLocaleString("en-GB", {
              weekday: "short",
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "UTC",
            });
          const timeTag = (x: number, t: number) => (
            <g transform={`translate(${x}, ${paneH})`}>
              <rect x={-62} y={2} width={124} height={20} rx={2} fill={COLOR} />
              <text x={0} y={16} textAnchor="middle" fontSize={11} fill="#fff" className="tabular">
                {date(t)}
              </text>
            </g>
          );
          return (
            <g style={{ pointerEvents: "none" }}>
              {/* price scale band between stop and target */}
              <rect
                x={width}
                y={Math.min(yTp, ySl)}
                width={axisW}
                height={Math.abs(ySl - yTp)}
                fill={COLOR}
                fillOpacity={0.15}
              />
              {priceTag(yTp, TV_PROFIT, box.tp)}
              {priceTag(yE, "#787b86", box.a.price)}
              {priceTag(ySl, TV_LOSS, box.sl)}
              {/* time axis band between the box edges */}
              <rect
                x={Math.min(xa, xb)}
                y={paneH}
                width={Math.abs(xb - xa)}
                height={ts.height()}
                fill={COLOR}
                fillOpacity={0.15}
              />
              {timeTag(xa, box.a.time)}
              {timeTag(xb, box.b.time)}
            </g>
          );
        })()}
      </svg>
      {textEdit &&
        (() => {
          const note = drawings.find((d) => d.id === textEdit.id);
          if (!note || note.type !== "text") return null;
          const p = xy(note.a);
          if (p.x === null || p.y === null) return null;
          // Enter saves; Esc / empty text removes a new note, or keeps the old text.
          const finish = (save: boolean) => {
            const list = getDrawings(symbol);
            const value = textEdit.value.trim();
            if (save && value) {
              setDrawings(list.map((d) => (d.id === note.id ? { ...note, text: value } : d)));
            } else if (!note.text) {
              setDrawings(list.filter((d) => d.id !== note.id));
              onSelect(null);
            }
            setTextEdit(null);
          };
          return (
            <input
              autoFocus
              value={textEdit.value}
              placeholder="Type a note, Enter to save"
              onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") finish(true);
                if (e.key === "Escape") finish(false);
              }}
              onBlur={() => finish(true)}
              onPointerDown={(e) => e.stopPropagation()}
              className="border-brand bg-surface text-foreground absolute z-20 h-7 w-56 rounded-md border px-2 text-[13px] shadow-md outline-none"
              style={{ left: p.x - 4, top: p.y - 18, pointerEvents: "auto" }}
            />
          );
        })()}
      {(() => {
        const box = shapes.find(
          (d) => d.id === selectedId && (d.type === "long" || d.type === "short"),
        );
        if (!box || !onUseLevels || (box.type !== "long" && box.type !== "short")) return null;
        const bx = timeToX(box.b.time);
        const by = series.priceToCoordinate(box.a.price);
        if (bx === null || by === null) return null;
        return (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() =>
              onUseLevels({
                side: box.type === "long" ? "buy" : "sell",
                entry: box.a.price,
                stopLoss: box.sl,
                takeProfit: box.tp,
              })
            }
            className="bg-brand text-brand-foreground hover:bg-brand/90 absolute z-10 rounded-md px-2.5 py-1 text-[11px] font-semibold shadow-md"
            style={{ left: Math.min(bx + 8, width - 110), top: by - 12, pointerEvents: "auto" }}
            title="Copy this entry, stop and target into the order panel"
          >
            Use in order
          </button>
        );
      })()}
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
  // TradingView-style handle: small white rounded square with a blue border.
  return (
    <rect
      x={x - 5}
      y={y - 5}
      width={10}
      height={10}
      rx={2.5}
      fill="#fff"
      stroke={COLOR}
      strokeWidth={1.5}
      style={{ pointerEvents: "all", cursor: "grab" }}
      onPointerDown={onDown}
    />
  );
}
