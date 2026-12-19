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
import type { CandleSeries, ChartApi, VolumeSeries } from "@/features/charting/chart-api";
import {
  BringToFront,
  Check,
  Copy,
  Lock,
  MoveRight,
  SendToBack,
  Settings2,
  Unlock,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pipsFor, TRADE_INTERVALS } from "@/features/market/symbols";
import { formatQuote, priceDecimals } from "@/lib/format";
import { useLocalPref } from "../use-local-pref";
import {
  copiedDrawing,
  copyDrawing,
  getDrawings,
  movedDrawing,
  placeCopy,
  isPattern,
  newDrawingId,
  PATTERN_POINTS,
  useDrawings,
  visibleOn,
  type Drawing,
  type DrawingPoint,
  type DrawingType,
  type DrawingStyle,
  intervalsFor,
  NEW_DRAWING_TIMEFRAMES_PREF,
  TIMEFRAME_CHOICES,
  type TimeframeChoice,
} from "../drawings-store";
import {
  arrowMarkerPoints,
  controlThrough,
  dashArray,
  FIB_ARC_LEVELS,
  FIB_CHANNEL_LEVELS,
  FIB_CIRCLE_LEVELS,
  FIB_EXT_LEVELS,
  FIB_FAN_LEVELS,
  FIB_LEVEL_SETS,
  FIB_LEVELS,
  FIB_TIME_ZONES,
  fibColor,
  rotatedRectCorners,
  TIME_ZONE_COLORS,
  toClosedPath,
  toPoints,
  type LineStyle,
} from "../drawing-geometry";
import { outcomeMove, positionOutcome, type PositionOutcome } from "../position-outcome";

/** "measure" is the temporary ruler (not saved), the others are saved drawings. */
export type DrawTool = "cursor" | "eraser" | "measure" | Exclude<DrawingType, "vela">;

/** The arrow keys move the selected drawing (up and down by this many pixels). */
const ARROW_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
const ARROW_PIXELS = 4;

/** TradingView's default drawing blue: reads well on candles in light and dark. */
const COLOR = "#2962ff";

/** Gann fan angles as price x time: 1x1 is the 45° line through the second click. */
const GANN_FAN: [number, number][] = [
  [8, 1],
  [4, 1],
  [3, 1],
  [2, 1],
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [1, 8],
];
const GANN_BOX_LEVELS = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
const GANN_COLORS = [
  "#f23645",
  "#ff9800",
  "#4caf50",
  "#089981",
  "#2962ff",
  "#673ab7",
  "#9c27b0",
  "#e91e63",
  "#787b86",
];

// ---- Per-drawing style (colour / thickness / line style) ----
const LINE_TYPES = new Set(["trend", "ray", "extended", "infoline", "angle"]);
const ONE_CLICK_LINES = new Set(["hray", "vline", "cross"]);
/** Drawings whose look the style bar can change. */
/** Tools drawn with three clicks (the third sets the channel width / second swing). */
const THREE_POINT = new Set([
  "channel",
  "flat",
  "disjoint",
  "pitchfork",
  "schiff",
  "mschiff",
  "fibext",
  "fibchannel",
  "sector",
  "triangle",
  "curve",
  "rotrect",
  "arc",
]);
/** Tools drawn click by click, finished with a double-click or Enter. */
const CLICK_PATHS = new Set(["path", "polyline"]);
const STYLEABLE = new Set([
  ...LINE_TYPES,
  ...ONE_CLICK_LINES,
  ...THREE_POINT,
  "regression",
  "vwap",
  "arrow",
  "arrowmarker",
  "circle",
  "ellipse",
  "brush",
  "highlighter",
  "path",
  "polyline",
  "flag",
  "pricenote",
  "callout",
  "note",
  "hline",
  "rect",
  "text",
  ...Object.keys(PATTERN_POINTS),
  "gannbox",
  "gannsquare",
  "gannfan",
]);
const STYLE_KEY = "jaguar-draw-style";
/**
 * Stickers for the emoji tool: Google's Noto emoji (Apache 2.0), saved as
 * small pictures in public/emoji so they look the same on every device.
 */
const EMOJIS = [
  "😂",
  "🤣",
  "😭",
  "😅",
  "😆",
  "😁",
  "😄",
  "😊",
  "😍",
  "🥰",
  "😘",
  "😎",
  "🤩",
  "🥳",
  "😏",
  "😌",
  "🤔",
  "🫡",
  "🤑",
  "🤗",
  "😤",
  "😡",
  "🤬",
  "😱",
  "😨",
  "😰",
  "😳",
  "🥶",
  "🥵",
  "🤯",
  "😵‍💫",
  "🤡",
  "💀",
  "👻",
  "😴",
  "🙄",
  "😬",
  "🫠",
  "🤐",
  "🤦",
  "🤷",
  "🙏",
  "👏",
  "💪",
  "🙌",
  "👀",
  "🤝",
  "👍",
  "👎",
  "✌️",
  "🫶",
  "🔥",
  "🚀",
  "💰",
  "💸",
  "💵",
  "💎",
  "📈",
  "📉",
  "🎯",
  "⚠️",
  "✅",
  "❌",
  "⭐",
  "💡",
  "⏰",
  "🛑",
  "🐂",
  "🐻",
  "🐆",
  "🐐",
  "🦁",
  "🍀",
  "🏆",
  "🥇",
  "🎉",
  "⚡",
  "💥",
  "🌙",
  "🧠",
  "❤️",
  "💔",
  "🏁",
  "📌",
];
/** The picture for an emoji: public/emoji/<code points>.webp (FE0F dropped). */
export const emojiSrc = (e: string) =>
  `/emoji/${[...e]
    .map((c) => c.codePointAt(0)!)
    .filter((c) => c !== 0xfe0f)
    .map((c) => c.toString(16))
    .join("_")}.webp`;
/** Supply and demand zones: their own default colours, a colour choice, no line style. */
const ZONE_TYPES = new Set(["zone", "supply"]);
export const ZONE_DEFAULT: Record<string, string> = { supply: "#f23645", zone: "#787b86" };
const ZONE_KEY = "jaguar-zone-colors";
/** The colour you last gave each kind of zone, so new ones come out the same. */
function zoneColors(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(ZONE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
function saveZoneColor(type: string, color: string) {
  try {
    localStorage.setItem(ZONE_KEY, JSON.stringify({ ...zoneColors(), [type]: color }));
  } catch {
    /* private window: just this zone */
  }
}
/** Grey fills read lighter, so they get a bit more; colours stay faint. */
const zoneOpacity = (color: string, selected: boolean) =>
  color.toLowerCase() === "#787b86" || color.toLowerCase() === "#9598a1"
    ? selected
      ? 0.3
      : 0.22
    : selected
      ? 0.2
      : 0.13;
export const SWATCHES = [
  { color: "#2962ff", name: "Blue" },
  { color: "#9598a1", name: "Ash" },
  { color: "#d1d4dc", name: "Light ash" },
  { color: "#131722", name: "Black" },
  { color: "#f23645", name: "Red" },
  { color: "#089981", name: "Green" },
  { color: "#ff9800", name: "Orange" },
  { color: "#9c27b0", name: "Purple" },
];
const styleOf = (d: DrawingStyle): LineStyle => ({
  color: d.color ?? COLOR,
  width: d.width ?? 1.5,
  dash: d.dash ?? "solid",
});
/** The style you used last, so new lines come out the way you like them. */
function lastStyle(): DrawingStyle {
  try {
    return JSON.parse(localStorage.getItem(STYLE_KEY) ?? "{}") as DrawingStyle;
  } catch {
    return {};
  }
}
function saveLastStyle(s: DrawingStyle) {
  try {
    localStorage.setItem(STYLE_KEY, JSON.stringify(s));
  } catch {}
}
/** TradingView's position-tool colours (teal target, red stop) and their soft zone fills. */
const TV_PROFIT = "#089981";
const TV_LOSS = "#f23645";
const TV_PROFIT_FILL = "rgba(8, 153, 129, 0.2)";
const TV_LOSS_FILL = "rgba(242, 54, 69, 0.2)";
/** TradingView's grey for the position tool's dashed trade path. */
const TV_TRADE_PATH = "#787b86";
/** How much of a position box is covered after its stop or target was hit (the trade is over). */
const POSITION_DONE_FADE = 0.55;
/** The position tag's words for each outcome (position-outcome.ts). */
const OUTCOME_WORDS: Record<PositionOutcome["status"], string> = {
  waiting: "Entry not reached",
  open: "Open PnL",
  target: "Closed at target",
  stop: "Closed at stop",
  ended: "Closed at box end",
};

type Apis = {
  chart: ChartApi;
  series: CandleSeries;
  /** Volume bars (also there when hidden): used by VWAP and volume profiles. */
  volume?: VolumeSeries;
};
type Bar = { time: number; open: number; high: number; low: number; close: number };
type Drag = {
  id: string;
  /** `p3` = the fourth point of a chart pattern. */
  mode: "move" | "a" | "b" | "c" | "tp" | "sl" | `p${number}`;
  start: DrawingPoint;
  orig: Drawing;
};

/** Levels of a position box, handed to the order panel ("Use in order"). */
export type BoxLevels = {
  /** The box's drawing id, so it can be cleared once the order is placed. */
  id: string;
  side: "buy" | "sell";
  entry: number;
  stopLoss: number;
  takeProfit: number;
};

/** Your "new drawings show on" choice, read when a drawing is added. */
function newDrawingChoice(): TimeframeChoice {
  try {
    // Saved as plain text by useLocalPref.
    const v = localStorage.getItem(NEW_DRAWING_TIMEFRAMES_PREF) ?? "all";
    return (TIMEFRAME_CHOICES as readonly string[]).includes(v) ? (v as TimeframeChoice) : "all";
  } catch {
    return "all";
  }
}

export function DrawingLayer({
  getApis,
  ready,
  symbol,
  drawingsFor,
  tool,
  onToolChange,
  magnet,
  locked,
  hidden,
  selectedId,
  onSelect,
  onUseLevels,
  riskAmount = 50,
  snapshot,
  interval,
  keepTool = false,
  velaAt,
}: {
  getApis: () => Apis | null;
  ready: boolean;
  symbol: string;
  /** Where the drawings are kept, when not under the market's own name (TradeChart). */
  drawingsFor?: string;
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
  magnet: boolean;
  locked: boolean;
  hidden: boolean;
  /** The chart's timeframe: drawings set to other timeframes stay off the chart. */
  interval?: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** "Use in order": copy a position box's entry / stop / target to the order panel. */
  onUseLevels?: (levels: BoxLevels) => void;
  /** $ risked per trade (balance x risk %), for the box's Qty / Amount / Open PnL. */
  riskAmount?: number;
  /**
   * Show these drawings instead of the market's saved ones, read-only. The
   * journal uses it to show a trade's chart exactly as it was at entry.
   */
  snapshot?: Drawing[];
  /** Keep drawing: the tool stays on after each drawing (Esc to stop). */
  keepTool?: boolean;
  /**
   * The chart's own drawing (a Vela trend line...) under a spot, in px from the
   * chart's top left. Our filled boxes let the click through to it: the line wins.
   */
  velaAt?: (x: number, y: number) => string | null;
}) {
  const drawn = drawingsFor ?? symbol;
  const [stored, setStored] = useDrawings(drawn);
  const [velaUnder, setVelaUnder] = useState(false);
  useEffect(() => {
    if (!velaAt) return;
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return; // mid-drag: keep what was picked
      const box = rootRef.current?.getBoundingClientRect();
      if (!box) return;
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
      const under = inside && !!velaAt(x, y);
      setVelaUnder((was) => (was === under ? was : under));
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [velaAt]);
  const all = snapshot ?? stored;
  // The chart shows its own drawings itself (see vela-drawings.ts).
  const drawings = useMemo(() => all.filter((d) => d.type !== "vela"), [all]);
  const readOnly = snapshot !== undefined;
  const setDrawings = useCallback(
    (list: Drawing[]) => {
      if (!readOnly) setStored(list);
    },
    [readOnly, setStored],
  );
  const [draft, setDraftState] = useState<Drawing | null>(null);
  // The in-progress shape also lives in a ref: pointer events can arrive faster
  // than React re-renders, and handlers must always see the latest version.
  const draftRef = useRef<Drawing | null>(null);
  /** Three-click tools: 1 = placing b, 2 = placing c. */
  const stageRef = useRef<1 | 2>(1);
  const setDraft = (d: Drawing | null) => {
    draftRef.current = d;
    setDraftState(d);
  };
  /** A drawing being moved / reshaped (shown live, saved on release). */
  const [editing, setEditing] = useState<Drawing | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** The text note being typed / edited (inline editor over the chart). */
  const [textEdit, setTextEdit] = useState<{ id: string; value: string } | null>(null);
  const [emoji, setEmoji] = useLocalPref<string>("jaguar-draw-emoji", EMOJIS[0]);
  /** Drawing whose Settings window is open, and which tab. */
  const [settings, setSettings] = useState<{
    id: string;
    tab: "style" | "text" | "coords" | "visibility";
  } | null>(null);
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
        setDrawings(getDrawings(drawn).filter((d) => d.id !== selectedId));
        onSelect(null);
      } else if (e.key === "Enter" && CLICK_PATHS.has(draftRef.current?.type ?? "")) {
        // Same as a double-click on the chart: finishes the path.
        rootRef.current?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && selectedId) {
        const d = getDrawings(drawn).find((x) => x.id === selectedId);
        if (d) copyDrawing(drawn, d);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        const clip = copiedDrawing();
        const series = getApis()?.series;
        const data = (series?.data() ?? []) as unknown as Bar[];
        if (!clip || data.length < 2) return;
        e.preventDefault();
        const gap = data[data.length - 1].time - data[data.length - 2].time;
        // Same market: a little to the right of the original. Another: at the latest candle.
        const at =
          clip.from === drawn
            ? { time: clip.drawing.a.time + gap * 5, price: clip.drawing.a.price }
            : { time: data[data.length - 1].time, price: data[data.length - 1].close };
        const copy = placeCopy(clip.drawing, at);
        setDrawings([...getDrawings(drawn), copy]);
        onSelect(copy.id);
      } else if (
        ARROW_KEYS.has(e.key) &&
        selectedId &&
        !locked &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        // TradingView's arrows: move the selected drawing one candle, or a few pixels up or down.
        const d = getDrawings(drawn).find((x) => x.id === selectedId);
        const series = getApis()?.series;
        const data = (series?.data() ?? []) as unknown as Bar[];
        if (!d || d.locked || !series || data.length < 2) return;
        e.preventDefault();
        const gap = data[data.length - 1].time - data[data.length - 2].time;
        const at = { ...d.a };
        if (e.key === "ArrowLeft") at.time -= gap;
        else if (e.key === "ArrowRight") at.time += gap;
        else {
          const y = series.priceToCoordinate(d.a.price);
          const p =
            y === null
              ? null
              : series.coordinateToPrice(y + (e.key === "ArrowUp" ? -ARROW_PIXELS : ARROW_PIXELS));
          if (p === null || !(p > 0)) return;
          at.price = p;
        }
        setDrawings(getDrawings(drawn).map((x) => (x.id === d.id ? movedDrawing(x, at) : x)));
      } else if (e.key === "Escape") {
        setDraft(null);
        setMeasure(null);
        onSelect(null);
        if (tool !== "cursor") onToolChange("cursor");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawn, selectedId, locked, tool, onSelect, onToolChange, setDrawings, setMeasure, getApis]);

  const apis = ready ? getApis() : null;
  if (!apis || hidden)
    return <div ref={rootRef} className="pointer-events-none absolute inset-0" />;
  const { chart, series } = apis;
  const bars = series.data() as unknown as Bar[];
  const n = bars.length;
  const step = n > 1 ? bars[n - 1].time - bars[n - 2].time : 60;
  const volumeSeries = apis.volume;
  let volMap: Map<number, number> | null = null;
  /** Volume of the candle at `t` (1 if unknown, so VWAP falls back to a plain average). */
  const volumeAt = (t: number) => {
    volMap ??= new Map((volumeSeries?.data() ?? []).map((v) => [v.time, v.value]));
    return volMap.get(t) || 1;
  };
  const candleWidth = Math.max(1, chart.timeScale().spacing() * 0.6);
  /** Semi-transparent candles (bars pattern, ghost feed). */
  const ghostCandles = (rows: { time: number; o: number; h: number; l: number; c: number }[]) =>
    rows.map((k) => {
      const x = timeToX(k.time);
      const [yo, yh, yl, yc] = [k.o, k.h, k.l, k.c].map((v) => series.priceToCoordinate(v));
      if (x === null || yo === null || yh === null || yl === null || yc === null) return null;
      const col = k.c >= k.o ? "#089981" : TV_LOSS;
      return (
        <g key={k.time} opacity={0.55} style={{ pointerEvents: "none" }}>
          <line x1={x} x2={x} y1={yh} y2={yl} stroke={col} strokeWidth={1} />
          <rect
            x={x - candleWidth / 2}
            y={Math.min(yo, yc)}
            width={candleWidth}
            height={Math.max(1, Math.abs(yc - yo))}
            fill={col}
          />
        </g>
      );
    });
  /** Volume profile of `range`, drawn from x1 to x2 (bars grow right from x1). */
  const profile = (d: Drawing, range: Bar[], x1: number, x2: number, selected: boolean) => {
    if (range.length < 2) return null;
    const lo = Math.min(...range.map((k) => k.low));
    const hi = Math.max(...range.map((k) => k.high));
    const rows = 24;
    const size = (hi - lo) / rows || 1;
    const up = new Array<number>(rows).fill(0);
    const down = new Array<number>(rows).fill(0);
    for (const k of range) {
      const i0 = Math.min(rows - 1, Math.floor((k.low - lo) / size));
      const i1 = Math.min(rows - 1, Math.floor((k.high - lo) / size));
      const share = volumeAt(k.time) / (i1 - i0 + 1);
      for (let i = i0; i <= i1; i++) (k.close >= k.open ? up : down)[i] += share;
    }
    const total = up.map((u, i) => u + down[i]);
    const max = Math.max(...total) || 1;
    const poc = total.indexOf(max);
    const maxW = Math.max(40, (x2 - x1) * 0.35);
    const yTop = series.priceToCoordinate(hi);
    const yBot = series.priceToCoordinate(lo);
    const yPoc = series.priceToCoordinate(lo + (poc + 0.5) * size);
    if (yTop === null || yBot === null) return null;
    return (
      <g key={d.id}>
        <rect
          x={x1}
          y={yTop}
          width={Math.max(2, x2 - x1)}
          height={Math.max(2, yBot - yTop)}
          fill="#2962ff"
          fillOpacity={selected ? 0.08 : 0.04}
          style={{
            pointerEvents: interactive ? "all" : "none",
            cursor: interactive ? "move" : undefined,
          }}
          onPointerDown={(e) => startDrag(e, d, "move")}
        />
        {total.map((_, i) => {
          const y0 = series.priceToCoordinate(lo + (i + 1) * size);
          const y1 = series.priceToCoordinate(lo + i * size);
          if (y0 === null || y1 === null) return null;
          const h = Math.max(1, y1 - y0 - 1);
          const wu = (up[i] / max) * maxW;
          const wd = (down[i] / max) * maxW;
          return (
            <g key={i} style={{ pointerEvents: "none" }}>
              <rect x={x1} y={y0} width={wu} height={h} fill="#089981" fillOpacity={0.45} />
              <rect x={x1 + wu} y={y0} width={wd} height={h} fill={TV_LOSS} fillOpacity={0.45} />
            </g>
          );
        })}
        {yPoc !== null && (
          <line
            x1={x1}
            x2={x2}
            y1={yPoc}
            y2={yPoc}
            stroke={TV_LOSS}
            strokeWidth={1.5}
            style={{ pointerEvents: "none" }}
          />
        )}
      </g>
    );
  };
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
  const timeToX = (t: number) => {
    // Between two candles is fine: a drawing made on 5m still lines up on 1h.
    return ts.logicalToCoordinate(toLogical(t));
  };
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
    if (STYLEABLE.has(d.type)) d = { ...lastStyle(), ...d };
    // Your "new drawings show on" setting (drawings-store intervalsFor).
    if (!d.intervals) {
      const show = intervalsFor(newDrawingChoice(), interval);
      if (show) d = { ...d, intervals: show };
    }
    if (ZONE_TYPES.has(d.type) && !d.color) {
      const saved = zoneColors()[d.type];
      if (saved) d = { ...d, color: saved };
    }
    // New zones are as wide as you drag them; the zone's toolbar can stretch one to the right.
    if ((d.type === "zone" || d.type === "supply") && d.extend === undefined)
      d = { ...d, extend: false };
    if (d.type === "barspattern" && !d.pattern.length) {
      // Copy the candles between the two clicks and place the copy right after them.
      const all = (getApis()?.series.data() ?? []) as unknown as Bar[];
      const t0 = Math.min(d.a.time, d.b.time);
      const t1 = Math.max(d.a.time, d.b.time);
      const src = all.filter((k) => k.time >= t0 && k.time <= t1);
      if (!src.length) return;
      const gap = all.length > 1 ? all[all.length - 1].time - all[all.length - 2].time : 60;
      const base = src[0].open;
      const last = src[src.length - 1];
      const start = last.time + gap;
      d = {
        ...d,
        a: { time: start, price: last.close },
        b: { time: start + (src.length - 1) * gap, price: last.close },
        pattern: src.map((k) => [k.open / base, k.high / base, k.low / base, k.close / base]),
      };
    }
    setDrawings([...getDrawings(drawn), d]); // latest saved list, never a stale copy
    if (!keepTool || d.type === "callout") {
      onSelect(d.id);
      onToolChange("cursor");
    }
    if (d.type === "callout" && !d.text) setTextEdit({ id: d.id, value: "" });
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
    if (tool === "hray" || tool === "vline" || tool === "cross")
      return add({ id: newDrawingId(), type: tool, a: pt });
    if (tool === "vwap" || tool === "avprofile")
      return add({ id: newDrawingId(), type: tool, a: pt });
    if (tool === "arrowup" || tool === "arrowdown" || tool === "flag" || tool === "pricelabel")
      return add({ id: newDrawingId(), type: tool, a: pt });
    if (tool === "emoji") return add({ id: newDrawingId(), type: "emoji", a: pt, text: emoji });
    if (tool === "note") {
      const note: Drawing = { id: newDrawingId(), type: "note", a: pt, text: "" };
      add(note);
      setTextEdit({ id: note.id, value: "" });
      return;
    }
    if (tool === "brush" || tool === "highlighter") {
      // Freehand: points are added while the button is held, finished on release.
      setDraft({ id: newDrawingId(), type: tool, a: pt, points: [pt] });
      return;
    }
    if (isPattern(tool)) {
      // Chart patterns: one click per swing point; done after the last one.
      const need = PATTERN_POINTS[tool].length;
      const cur = draftRef.current;
      if (cur && cur.type === tool) {
        const fixed = [...cur.points.slice(0, -1), pt];
        if (fixed.length >= need) {
          setDraft(null);
          return add({ ...cur, points: fixed });
        }
        setDraft({ ...cur, points: [...fixed, pt] });
      } else {
        setDraft({ id: newDrawingId(), type: tool, a: pt, points: [pt, pt] });
      }
      return;
    }
    if (tool === "path" || tool === "polyline") {
      // Each click adds a corner; double-click or Enter finishes.
      const cur = draftRef.current;
      if (cur && cur.type === tool) {
        setDraft({ ...cur, points: [...cur.points.slice(0, -1), pt, pt] });
      } else {
        setDraft({ id: newDrawingId(), type: tool, a: pt, points: [pt, pt] });
      }
      return;
    }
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
      if (THREE_POINT.has(tool) && stageRef.current === 1) {
        // second click of a three-click tool: fix b, now place c
        stageRef.current = 2;
        setDraft({ ...current, b: pt, c: pt } as Drawing);
        return;
      }
      // last click
      setDraft(null);
      return add(
        (THREE_POINT.has(tool) ? { ...current, c: pt } : { ...current, b: pt }) as Drawing,
      );
    }
    stageRef.current = 1;
    setDraft(
      (THREE_POINT.has(tool)
        ? { id: newDrawingId(), type: tool, a: pt, b: pt, c: pt }
        : tool === "barspattern"
          ? { id: newDrawingId(), type: tool, a: pt, b: pt, pattern: [] }
          : tool === "callout"
            ? { id: newDrawingId(), type: tool, a: pt, b: pt, text: "" }
            : { id: newDrawingId(), type: tool, a: pt, b: pt }) as Drawing,
    );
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
    const pt = pointFrom(e, false);
    if (!pt) return;
    if (current.type === "brush" || current.type === "highlighter") {
      if (e.buttons & 1) setDraft({ ...current, points: [...current.points, pt] });
      return;
    }
    if (
      "points" in current &&
      (current.type === "path" || current.type === "polyline" || isPattern(current.type))
    ) {
      setDraft({ ...current, points: [...current.points.slice(0, -1), pt] } as Drawing);
      return;
    }
    if (THREE_POINT.has(current.type) && stageRef.current === 2)
      setDraft({ ...current, c: pt } as Drawing);
    else
      setDraft({
        ...current,
        b: pt,
        ...(THREE_POINT.has(current.type) ? { c: pt } : {}),
      } as Drawing);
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
    if (draft && (draft.type === "brush" || draft.type === "highlighter")) {
      setDraft(null);
      if (draft.points.length > 1) add(draft);
      return;
    }
    if (!draft || !start || !("b" in draft)) return;
    // Dragged far enough: finish now (otherwise wait for a second click).
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
      if (THREE_POINT.has(draft.type)) {
        // dragged the first line: now click to place the third point
        if (stageRef.current === 1) stageRef.current = 2;
        return;
      }
      setDraft(null);
      add(draft);
    }
  }

  /** Finish a path: drop the live (mouse) point, keep it if it has 2+ corners. */
  function finishPath() {
    const cur = draftRef.current;
    if (!cur || (cur.type !== "path" && cur.type !== "polyline")) return;
    setDraft(null);
    // A double-click also adds the same point twice: drop repeats at the end.
    const pts = cur.points
      .slice(0, -1)
      .filter((p, i, all) => i === 0 || p.time !== all[i - 1].time || p.price !== all[i - 1].price);
    if (pts.length > 1) add({ ...cur, points: pts });
  }

  // ---- Selecting / moving / reshaping with the cursor ----
  function startDrag(e: React.PointerEvent, d: Drawing, mode: Drag["mode"]) {
    e.stopPropagation();
    e.preventDefault();
    // Right-click: select it, so the chart's menu can copy it or draw another.
    if (e.button === 2) {
      onSelect(d.id);
      return;
    }
    if (tool === "eraser") {
      // Eraser: clicking a drawing deletes it.
      setDrawings(getDrawings(drawn).filter((x) => x.id !== d.id));
      onSelect(null);
      return;
    }
    onSelect(d.id);
    if (locked || d.locked) return;
    const start = pointFrom(e, false);
    if (!start) return;
    const drag: Drag = { id: d.id, mode, start, orig: d };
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
      } else if (mode.startsWith("p") && "points" in o) {
        // Reshape a chart pattern: move one of its swing points.
        const i = Number(mode.slice(1));
        const points = o.points.map((q, j) => (j === i ? pt : q));
        latest = { ...o, a: points[0], points };
      } else if (mode === "move" && "points" in o) {
        latest = { ...o, a: shift(o.a), points: o.points.map(shift) };
      } else if (mode === "move") {
        latest =
          o.type === "hline"
            ? { ...o, a: { ...o.a, price: o.a.price + dp } }
            : !("b" in o)
              ? { ...o, a: shift(o.a) }
              : "c" in o
                ? { ...o, a: shift(o.a), b: shift(o.b), c: shift(o.c) }
                : { ...o, a: shift(o.a), b: shift(o.b) };
      } else if ("b" in o && (mode === "a" || mode === "b" || (mode === "c" && "c" in o))) {
        latest = { ...o, [mode]: pt };
      }
      setEditing(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setEditing(null);
      if (latest !== d) setDrawings(getDrawings(drawn).map((x) => (x.id === d.id ? latest : x)));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  /** The ruler: box from start to end, arrows, and a change / bars / time label. */
  /** " · 23.5 pips" for forex (pips are how forex traders count), nothing for crypto. */
  function pipsText(distance: number): string {
    const pips = pipsFor(symbol, distance);
    return pips === null ? "" : ` · ${pips.toFixed(1)} pips`;
  }

  function renderMeasure(
    m: { a: DrawingPoint; b: DrawingPoint },
    mode: "both" | "price" | "date" = "both",
  ) {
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
      mode !== "date" &&
        `${change >= 0 ? "+" : "−"}${formatQuote(Math.abs(change))} (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%)${pipsText(change)}`,
      mode !== "price" && `${bars} bars, ${span}`,
    ].filter((l): l is string => Boolean(l));
    const boxH = lines.length * 15 + 8;
    const lw = Math.max(...lines.map((l) => l.length)) * 6.6 + 18;
    const labelY = up ? y - boxH - 8 : y + hgt + 8;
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
        {mode !== "date" && hgt > 12 && arrow(midX, pa.y, midX, pb.y)}
        {mode !== "price" && w > 12 && arrow(pa.x, midY, pb.x, midY)}
        <g transform={`translate(${midX}, ${labelY})`}>
          <rect x={-lw / 2} y={0} width={lw} height={boxH} rx={3} fill={color} />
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

  /** Harmonic, head and shoulders, triangle, three drives and Elliott wave patterns. */
  function renderPattern(d: Extract<Drawing, { points: DrawingPoint[] }>, selected: boolean) {
    const st = styleOf(d);
    const labels = PATTERN_POINTS[d.type as keyof typeof PATTERN_POINTS];
    const raw = d.points.map((p) => xy(p));
    if (raw.some((p) => p.x === null || p.y === null)) return null;
    const pts = raw as { x: number; y: number }[];
    const prices = d.points.map((p) => p.price);
    const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const fill = d.noFill ? 0 : 0.12;
    const poly = (idx: number[], key: string) =>
      idx.every((i) => pts[i]) && (
        <polygon
          key={key}
          points={idx.map((i) => `${pts[i].x},${pts[i].y}`).join(" ")}
          fill={st.color}
          fillOpacity={fill}
          style={{ pointerEvents: "none" }}
        />
      );
    /** Dashed line between two points, with a ratio label in the middle. */
    const ratio = (i: number, j: number, value: number, key: string) =>
      pts[i] &&
      pts[j] &&
      Number.isFinite(value) && (
        <g key={key} style={{ pointerEvents: "none" }}>
          <line
            x1={pts[i].x}
            y1={pts[i].y}
            x2={pts[j].x}
            y2={pts[j].y}
            stroke={st.color}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          <text
            x={(pts[i].x + pts[j].x) / 2}
            y={(pts[i].y + pts[j].y) / 2 - 4}
            fontSize={10.5}
            textAnchor="middle"
            fill={st.color}
            className="tabular"
          >
            {value.toFixed(3)}
          </text>
        </g>
      );
    const leg = (i: number, j: number) => Math.abs(prices[j] - prices[i]);
    const extras: React.ReactNode[] = [];
    if (d.type === "xabcd") {
      extras.push(poly([0, 1, 2], "xab"), poly([2, 3, 4], "bcd"));
      extras.push(
        ratio(0, 2, leg(1, 2) / leg(0, 1), "xb"),
        ratio(1, 3, leg(2, 3) / leg(1, 2), "ac"),
      );
      extras.push(
        ratio(2, 4, leg(3, 4) / leg(2, 3), "bd"),
        ratio(0, 4, leg(1, 4) / leg(0, 1), "xd"),
      );
    } else if (d.type === "abcd") {
      extras.push(
        ratio(0, 2, leg(1, 2) / leg(0, 1), "ac"),
        ratio(1, 3, leg(2, 3) / leg(1, 2), "bd"),
      );
    } else if (d.type === "hs" && pts[4]) {
      // Neckline: through the two lows between the shoulders and the head, across the pattern.
      const [n1, n2] = [pts[2], pts[4]];
      const slope = (n2.y - n1.y) / (n2.x - n1.x || 1);
      const x1 = pts[0].x;
      const x2 = pts[pts.length - 1].x;
      extras.push(
        poly(
          pts.map((_, i) => i),
          "area",
        ),
      );
      extras.push(
        <g key="neck" style={{ pointerEvents: "none" }}>
          <line
            x1={x1}
            y1={n1.y + slope * (x1 - n1.x)}
            x2={x2}
            y2={n1.y + slope * (x2 - n1.x)}
            stroke={st.color}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <text x={x2 + 4} y={n1.y + slope * (x2 - n1.x) + 4} fontSize={10.5} fill={st.color}>
            Neckline
          </text>
        </g>,
      );
    } else if (d.type === "tripattern" && pts[3]) {
      // The two trend lines (A-C and B-D), carried on to where they meet.
      const lineThrough = (p: { x: number; y: number }, q: { x: number; y: number }) => {
        const m = (q.y - p.y) / (q.x - p.x || 1);
        return (x: number) => p.y + m * (x - p.x);
      };
      const top = lineThrough(pts[0], pts[2]);
      const bot = lineThrough(pts[1], pts[3]);
      const mDiff = top(1) - top(0) - (bot(1) - bot(0));
      const meet = mDiff !== 0 ? (bot(0) - top(0)) / mDiff : Infinity;
      const end = Math.min(width, Number.isFinite(meet) && meet > pts[3].x ? meet : width);
      const start = Math.min(pts[0].x, pts[1].x);
      extras.push(
        <polygon
          key="tri"
          points={`${start},${top(start)} ${end},${top(end)} ${end},${bot(end)} ${start},${bot(start)}`}
          fill={st.color}
          fillOpacity={fill}
          style={{ pointerEvents: "none" }}
        />,
        ...[top, bot].map((f, i) => (
          <line
            key={`tl${i}`}
            x1={start}
            y1={f(start)}
            x2={end}
            y2={f(end)}
            stroke={st.color}
            strokeWidth={1}
            style={{ pointerEvents: "none" }}
          />
        )),
      );
    }
    const isPeak = (i: number) => {
      const prev = pts[i - 1]?.y ?? Infinity;
      const next = pts[i + 1]?.y ?? Infinity;
      const nb = [pts[i - 1]?.y, pts[i + 1]?.y].filter((v) => v !== undefined) as number[];
      if (!nb.length) return false;
      return pts[i].y <= Math.min(prev, next);
    };
    return (
      <g key={d.id}>
        {extras}
        <polyline
          points={line}
          fill="none"
          stroke={st.color}
          strokeWidth={st.width + (selected ? 0.5 : 0)}
          strokeDasharray={dashArray(st.dash, st.width)}
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
        <polyline
          points={line}
          fill="none"
          stroke="transparent"
          strokeWidth={10}
          style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
          onPointerDown={(e) => startDrag(e, d, "move")}
        />
        {pts.map((p, i) =>
          labels[i] ? (
            <text
              key={`l${i}`}
              x={p.x}
              y={isPeak(i) ? p.y - 8 : p.y + 16}
              fontSize={11.5}
              fontWeight={600}
              textAnchor="middle"
              fill={st.color}
              style={{ pointerEvents: "none" }}
            >
              {labels[i]}
            </text>
          ) : null,
        )}
        {selected &&
          interactive &&
          d.id !== draft?.id &&
          pts.map((p, i) => (
            <Handle key={`h${i}`} x={p.x} y={p.y} onDown={(e) => startDrag(e, d, `p${i}`)} />
          ))}
      </g>
    );
  }

  /** Gann box, Gann square and Gann fan, from two corner points. */
  function renderGann(
    d: Extract<Drawing, { type: "gannbox" | "gannsquare" | "gannfan" }>,
    a: { x: number; y: number },
    b: { x: number; y: number },
    selected: boolean,
  ) {
    const st = styleOf(d);
    const drag = (e: React.PointerEvent) => startDrag(e, d, "move");
    const handles = selected && interactive && (
      <>
        <Handle x={a.x} y={a.y} onDown={(e) => startDrag(e, d, "a")} />
        <Handle x={b.x} y={b.y} onDown={(e) => startDrag(e, d, "b")} />
      </>
    );
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (d.type === "gannfan") {
      // Gann angles: 1x1 runs through b (one price step per time step); 2x1 is
      // twice as steep, 1x2 half as steep, and so on.
      const k = Math.max(1, ((dx >= 0 ? width : 0) - a.x) / (dx || 1));
      return (
        <g key={d.id}>
          {GANN_FAN.map(([pr, t], i) => {
            const r = pr / t;
            const ex = a.x + dx * k;
            const ey = a.y + dy * r * k;
            const color = GANN_COLORS[i % GANN_COLORS.length];
            return (
              <g key={`${pr}x${t}`}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={ex}
                  y2={ey}
                  stroke={color}
                  strokeWidth={pr === t ? 1.5 : 1}
                  style={{ pointerEvents: "none" }}
                />
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={ex}
                  y2={ey}
                  stroke="transparent"
                  strokeWidth={10}
                  style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                  onPointerDown={drag}
                />
                <text
                  x={b.x + 4}
                  y={a.y + dy * r - 3}
                  fontSize={10.5}
                  fill={color}
                  style={{ pointerEvents: "none" }}
                >
                  {pr}x{t}
                </text>
              </g>
            );
          })}
          {handles}
        </g>
      );
    }
    const x1 = Math.min(a.x, b.x);
    const y1 = Math.min(a.y, b.y);
    const w = Math.abs(dx);
    const h = Math.abs(dy);
    const levels = d.type === "gannbox" ? GANN_BOX_LEVELS : [0, 0.25, 0.5, 0.75, 1];
    const at = (from: number, size: number, sign: number, l: number) => from + sign * size * l;
    const sx = Math.sign(dx) || 1;
    const sy = Math.sign(dy) || 1;
    return (
      <g key={d.id}>
        <rect
          x={x1}
          y={y1}
          width={w}
          height={h}
          fill={st.color}
          fillOpacity={d.noFill ? 0 : 0.06}
          stroke={st.color}
          strokeWidth={1}
          style={{
            pointerEvents: interactive ? "all" : "none",
            cursor: interactive ? "move" : undefined,
          }}
          onPointerDown={drag}
        />
        {levels.slice(1, -1).map((l, i) => {
          const color = GANN_COLORS[i % GANN_COLORS.length];
          const vx = at(a.x, w, sx, l);
          const hy = at(a.y, h, sy, l);
          return (
            <g key={l} style={{ pointerEvents: "none" }}>
              <line x1={vx} y1={y1} x2={vx} y2={y1 + h} stroke={color} strokeWidth={1} />
              <line x1={x1} y1={hy} x2={x1 + w} y2={hy} stroke={color} strokeWidth={1} />
              <text
                x={vx}
                y={y1 - 4}
                fontSize={10}
                textAnchor="middle"
                fill={color}
                className="tabular"
              >
                {l}
              </text>
              <text
                x={x1 - 4}
                y={hy + 3.5}
                fontSize={10}
                textAnchor="end"
                fill={color}
                className="tabular"
              >
                {l}
              </text>
            </g>
          );
        })}
        <g style={{ pointerEvents: "none" }} stroke={st.color} strokeWidth={1} strokeOpacity={0.7}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          <line x1={a.x} y1={b.y} x2={b.x} y2={a.y} />
          {d.type === "gannsquare" &&
            [0.25, 0.5, 0.75, 1].map((r) => (
              <path
                key={r}
                d={`M ${a.x + dx * r} ${a.y} A ${w * r} ${h * r} 0 0 ${dx * dy > 0 ? 1 : 0} ${a.x} ${a.y + dy * r}`}
                fill="none"
              />
            ))}
        </g>
        {handles}
      </g>
    );
  }

  const shapes = [
    ...drawings
      .filter((d) => visibleOn(d, interval))
      .map((d) => (editing?.id === d.id ? editing : d)),
    ...(draft ? [draft] : []),
  ];
  // Drawings react to the pointer with the cursor (select / move) and the eraser (delete).
  const interactive = (tool === "cursor" || tool === "eraser") && !locked;
  /**
   * A filled box (zone, premium and discount) lying over a chart drawing would
   * catch its clicks. While the pointer is over such a drawing, the fills step
   * aside so the drawing underneath can be picked, changed or deleted.
   */
  const fillHit = interactive && !velaUnder;
  const hit = interactive ? "stroke" : "none";

  /**
   * Shapes sit above the chart, so a mouse wheel over a box or band would never
   * reach it and zoom would stop working there. Hand the wheel to the chart.
   */
  function forwardWheel(e: React.WheelEvent) {
    if (e.target instanceof HTMLInputElement) return;
    const canvas = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((el) => el instanceof HTMLCanvasElement && !rootRef.current?.contains(el));
    canvas?.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        clientX: e.clientX,
        clientY: e.clientY,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
      }),
    );
  }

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
      onWheel={forwardWheel}
      onDoubleClick={() => CLICK_PATHS.has(tool) && finishPath()}
    >
      <svg
        data-drawing-layer
        className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
      >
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

            if (d.type === "emoji") {
              if (a.x === null) return null;
              return (
                <g key={d.id}>
                  {selected && (
                    <circle
                      cx={a.x}
                      cy={a.y}
                      r={20}
                      fill="none"
                      stroke="#2962ff"
                      strokeDasharray="3 3"
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  <image
                    href={emojiSrc(d.text)}
                    x={a.x - 16}
                    y={a.y - 16}
                    width={32}
                    height={32}
                    style={{ pointerEvents: "none" }}
                  />
                  <circle
                    cx={a.x}
                    cy={a.y}
                    r={17}
                    fill="transparent"
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                </g>
              );
            }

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
                      fill={styleOf(d).color}
                      fillOpacity={d.noFill ? 0 : 0.08}
                      stroke={styleOf(d).color}
                      strokeWidth={1}
                    />
                  )}
                  <text
                    x={a.x}
                    y={a.y}
                    fontSize={13}
                    fontWeight={500}
                    fill={styleOf(d).color}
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
                    stroke={styleOf(d).color}
                    strokeWidth={styleOf(d).width + (selected ? 0.5 : 0)}
                    strokeDasharray={dashArray(styleOf(d).dash, styleOf(d).width)}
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
                    <rect x={-64} y={-9} width={64} height={18} rx={3} fill={styleOf(d).color} />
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

            if (d.type === "hray" || d.type === "vline" || d.type === "cross") {
              if (a.x === null) return null;
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              const da = dashArray(st.dash, st.width);
              const H = 4000; // taller than any pane; clipped
              const horiz = d.type !== "vline";
              const vert = d.type !== "hray";
              const x1 = d.type === "hray" ? a.x : 0;
              const hitStyle = {
                pointerEvents: hit,
                cursor: interactive ? "move" : undefined,
              } as const;
              return (
                <g key={d.id}>
                  {horiz && (
                    <>
                      <line
                        x1={x1}
                        x2={width}
                        y1={a.y}
                        y2={a.y}
                        stroke={st.color}
                        strokeWidth={sw}
                        strokeDasharray={da}
                      />
                      <line
                        x1={x1}
                        x2={width}
                        y1={a.y}
                        y2={a.y}
                        stroke="transparent"
                        strokeWidth={10}
                        style={hitStyle}
                        onPointerDown={(e) => startDrag(e, d, "move")}
                      />
                    </>
                  )}
                  {vert && (
                    <>
                      <line
                        x1={a.x}
                        x2={a.x}
                        y1={0}
                        y2={H}
                        stroke={st.color}
                        strokeWidth={sw}
                        strokeDasharray={da}
                      />
                      <line
                        x1={a.x}
                        x2={a.x}
                        y1={0}
                        y2={H}
                        stroke="transparent"
                        strokeWidth={10}
                        style={hitStyle}
                        onPointerDown={(e) => startDrag(e, d, "move")}
                      />
                    </>
                  )}
                  {selected && interactive && (
                    <Handle x={a.x} y={a.y} onDown={(e) => startDrag(e, d, "move")} />
                  )}
                </g>
              );
            }
            if (d.type === "vwap" || d.type === "avprofile") {
              if (a.x === null) return null;
              const from = bars.filter((k) => k.time >= d.a.time);
              if (!from.length) return null;
              if (d.type === "avprofile") {
                const end = timeToX(from[from.length - 1].time);
                return end === null ? null : profile(d, from, a.x, end, selected);
              }
              // Anchored VWAP: volume-weighted average price from the anchor candle on.
              let pv = 0;
              let vv = 0;
              const pts = from
                .map((k) => {
                  const v = volumeAt(k.time);
                  pv += ((k.high + k.low + k.close) / 3) * v;
                  vv += v;
                  const x = timeToX(k.time);
                  const y = series.priceToCoordinate(pv / vv);
                  return x === null || y === null ? null : `${x},${y}`;
                })
                .filter(Boolean);
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              const lastPt = pts[pts.length - 1]?.split(",").map(Number);
              return (
                <g key={d.id}>
                  <polyline
                    points={pts.join(" ")}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={sw}
                    strokeDasharray={dashArray(st.dash, sw)}
                    style={{ pointerEvents: "none" }}
                  />
                  <polyline
                    points={pts.join(" ")}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {lastPt && (
                    <text
                      x={lastPt[0] + 4}
                      y={lastPt[1] - 4}
                      fontSize={10.5}
                      fill={st.color}
                      style={{ pointerEvents: "none" }}
                    >
                      VWAP
                    </text>
                  )}
                  {selected && interactive && (
                    <Handle x={a.x} y={a.y} onDown={(e) => startDrag(e, d, "move")} />
                  )}
                </g>
              );
            }
            if (isPattern(d.type) && "points" in d) return renderPattern(d, selected);
            if (
              d.type === "brush" ||
              d.type === "highlighter" ||
              d.type === "path" ||
              d.type === "polyline"
            ) {
              const pts = d.points
                .map((p) => xy(p))
                .filter(
                  (p): p is { x: NonNullable<typeof p.x>; y: NonNullable<typeof p.y> } =>
                    p.x !== null && p.y !== null,
                );
              if (pts.length < 2) return null;
              const st = styleOf(d);
              const hl = d.type === "highlighter";
              const sw = hl ? 14 : st.width + (selected ? 0.5 : 0);
              const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
              const last = pts[pts.length - 1];
              const prev = pts[pts.length - 2];
              const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
              const head = (o: number) =>
                `${last.x - 9 * Math.cos(ang + o)},${last.y - 9 * Math.sin(ang + o)}`;
              const closed = d.type === "polyline";
              return (
                <g key={d.id}>
                  {closed && (
                    <polygon
                      points={line}
                      fill={st.color}
                      fillOpacity={d.noFill ? 0 : 0.1}
                      stroke="none"
                      style={{
                        pointerEvents: interactive ? "all" : "none",
                        cursor: interactive ? "move" : undefined,
                      }}
                      onPointerDown={(e) => startDrag(e, d, "move")}
                    />
                  )}
                  <polyline
                    points={closed ? `${line} ${pts[0].x},${pts[0].y}` : line}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={sw}
                    strokeOpacity={hl ? 0.35 : 1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={hl ? undefined : dashArray(st.dash, sw)}
                    style={{ pointerEvents: "none" }}
                  />
                  {d.type === "path" && (
                    <polyline
                      points={`${head(0.45)} ${last.x},${last.y} ${head(-0.45)}`}
                      fill="none"
                      stroke={st.color}
                      strokeWidth={sw}
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  <polyline
                    points={line}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={Math.max(10, sw)}
                    style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {selected &&
                    interactive &&
                    pts.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r={2.5}
                        fill="#fff"
                        stroke="#2962ff"
                        style={{ pointerEvents: "none" }}
                      />
                    ))}
                </g>
              );
            }

            if (
              d.type === "arrowup" ||
              d.type === "arrowdown" ||
              d.type === "flag" ||
              d.type === "pricelabel" ||
              d.type === "note"
            ) {
              if (a.x === null) return null;
              const body = {
                style: {
                  pointerEvents: interactive ? "all" : "none",
                  cursor: interactive ? "move" : undefined,
                } as React.CSSProperties,
                onPointerDown: (e: React.PointerEvent) => startDrag(e, d, "move"),
              };
              const ring = selected && (
                <circle
                  cx={a.x}
                  cy={a.y}
                  r={14}
                  fill="none"
                  stroke="#2962ff"
                  strokeDasharray="3 3"
                  style={{ pointerEvents: "none" }}
                />
              );
              if (d.type === "arrowup" || d.type === "arrowdown") {
                // TradingView's arrow marks: green up below the candle, red down above it.
                const up = d.type === "arrowup";
                const s = up ? 1 : -1;
                const col = up ? "#089981" : TV_LOSS;
                return (
                  <g key={d.id}>
                    <path
                      d={`M ${a.x} ${a.y} l -8 ${8 * s} h 5 v ${10 * s} h 6 v ${-10 * s} h 5 z`}
                      fill={col}
                      {...body}
                    />
                    {ring}
                  </g>
                );
              }
              if (d.type === "flag") {
                const col = styleOf(d).color;
                return (
                  <g key={d.id}>
                    <line x1={a.x} x2={a.x} y1={a.y} y2={a.y - 22} stroke={col} strokeWidth={1.5} />
                    <path
                      d={`M ${a.x} ${a.y - 22} h 14 l -4 5 l 4 5 h -14 z`}
                      fill={col}
                      {...body}
                    />
                    {ring}
                  </g>
                );
              }
              if (d.type === "pricelabel") {
                const text = formatQuote(d.a.price);
                const w = text.length * 6.6 + 14;
                return (
                  <g key={d.id}>
                    <path
                      d={`M ${a.x} ${a.y} l 6 -8 h ${w / 2 - 6} v -18 h ${-w} v 18 h ${w / 2 - 6} z`}
                      fill="#2962ff"
                      {...body}
                    />
                    <text
                      x={a.x}
                      y={a.y - 13}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={600}
                      fill="#fff"
                      className="tabular"
                      style={{ pointerEvents: "none" }}
                    >
                      {text}
                    </text>
                    {ring}
                  </g>
                );
              }
              // note: a dot with a speech bubble
              const col = styleOf(d).color;
              const noteText = "text" in d ? d.text : "";
              const w = Math.min(240, Math.max(60, noteText.length * 6.6 + 16));
              return (
                <g key={d.id}>
                  <circle cx={a.x} cy={a.y} r={5} fill={col} {...body} />
                  {noteText && (
                    <g>
                      <rect
                        x={a.x - 12}
                        y={a.y - 38}
                        width={w}
                        height={26}
                        rx={4}
                        fill={col}
                        {...body}
                      />
                      <text
                        x={a.x - 4}
                        y={a.y - 21}
                        fontSize={12}
                        fill="#fff"
                        style={{ pointerEvents: "none" }}
                      >
                        {noteText.length > 34 ? noteText.slice(0, 33) + "…" : noteText}
                      </text>
                    </g>
                  )}
                  {ring}
                </g>
              );
            }
            if (!("b" in d)) return null;
            const b = xy(d.b);
            if (a.x === null || b.x === null || b.y === null) return null;
            if (d.type === "gannbox" || d.type === "gannsquare" || d.type === "gannfan")
              return renderGann(d, { x: a.x, y: a.y }, { x: b.x, y: b.y }, selected);

            if (d.type === "long" || d.type === "short") {
              // TradingView position tool: soft teal target zone, soft pink stop
              // zone, and the trade replayed over the candles (position-outcome.ts):
              // a dashed line from where price reached the entry to where the
              // trade ended, a darker band while it ran, and the zones faded after
              // a stop or target was hit. It all moves as you drag the box. While
              // hovered / selected: Target, Stop and result tags with real sizing.
              const yTp = series.priceToCoordinate(d.tp);
              const ySl = series.priceToCoordinate(d.sl);
              if (yTp === null || ySl === null) return null;
              const ay: number = a.y; // narrowed for the helpers below
              const x1 = Math.min(a.x, b.x);
              const w = Math.max(4, Math.abs(b.x - a.x));
              const entry = d.a.price;
              const tpDist = Math.abs(d.tp - entry);
              const slDist = Math.abs(entry - d.sl);
              const qty = slDist > 0 ? riskAmount / slDist : 0;
              const outcome = positionOutcome(d, bars);
              const traded = outcome.status !== "waiting";
              const xEntry = traded ? timeToX(outcome.entryTime) : null;
              const xExit = traded ? timeToX(outcome.exitTime) : null;
              const yExit = traded ? series.priceToCoordinate(outcome.exitPrice) : null;
              const pathShown = xEntry !== null && xExit !== null && yExit !== null;
              const hitLevel = outcome.status === "target" || outcome.status === "stop";
              const result = traded ? qty * outcomeMove(d, outcome.exitPrice) : 0;
              const x2 = x1 + w;
              const rr = slDist > 0 ? tpDist / slDist : 0;
              const showTags = selected || hovered === d.id;
              const tpAbove = yTp < ay;
              const money = (v: number) =>
                v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
              /** An exact price, with the decimals the market uses. */
              const at = (p: number) => {
                const dp = priceDecimals(p);
                return p.toLocaleString("en-US", {
                  minimumFractionDigits: dp,
                  maximumFractionDigits: dp,
                });
              };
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
                  {pathShown && (
                    <>
                      {/* while the trade ran: entry -> where it ended, in the result's colour */}
                      <rect
                        x={Math.min(xEntry, xExit)}
                        y={Math.min(ay, yExit)}
                        width={Math.max(1, Math.abs(xExit - xEntry))}
                        height={Math.abs(yExit - ay)}
                        fill={result >= 0 ? TV_PROFIT_FILL : TV_LOSS_FILL}
                        style={{ pointerEvents: "none" }}
                      />
                      {/* after a stop or target was hit, the rest of the box is over */}
                      {hitLevel && xExit < x2 && (
                        <rect
                          x={xExit}
                          y={Math.min(yTp, ySl)}
                          width={x2 - xExit}
                          height={Math.abs(ySl - yTp)}
                          style={{
                            fill: "var(--color-background)",
                            fillOpacity: POSITION_DONE_FADE,
                            pointerEvents: "none",
                          }}
                        />
                      )}
                      <line
                        x1={xEntry}
                        y1={ay}
                        x2={xExit}
                        y2={yExit}
                        stroke={TV_TRADE_PATH}
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        style={{ pointerEvents: "none" }}
                      />
                    </>
                  )}
                  {showTags && (
                    <>
                      {tag(tpAbove ? Math.min(yTp, ay) - 16 : Math.max(yTp, ay) + 16, TV_PROFIT, [
                        `Target ${at(d.tp)}: ${money(tpDist)}${pipsText(tpDist)} (${((tpDist / entry) * 100).toFixed(3)}%), Amount: ${money(qty * tpDist)}`,
                      ])}
                      {tag(tpAbove ? Math.max(ySl, ay) + 16 : Math.min(ySl, ay) - 16, TV_LOSS, [
                        `Stop ${at(d.sl)}: ${money(slDist)}${pipsText(slDist)} (${((slDist / entry) * 100).toFixed(3)}%), Amount: ${money(qty * slDist)}`,
                      ])}
                      {/* Just inside the profit zone, past the entry line (like TradingView). */}
                      {tag(ay + (tpAbove ? -24 : 24), result >= 0 ? TV_PROFIT : TV_LOSS, [
                        `Entry ${at(entry)} · ${OUTCOME_WORDS[outcome.status]}${traded ? `: ${money(result)}` : ""}, Qty: ${Number(qty.toPrecision(3))}`,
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

            if (d.type === "zone" || d.type === "supply") {
              // Supply zone (faint red) / demand zone (ash): soft box, no border,
              // extends right so the zone stays in view as new candles print.
              const zoneColor = d.color ?? ZONE_DEFAULT[d.type];
              const x1 = Math.min(a.x, b.x);
              const y1 = Math.min(a.y, b.y);
              const zh = Math.abs(b.y - a.y);
              const zw =
                d.extend === false ? Math.max(4, Math.abs(b.x - a.x)) : Math.max(4, width - x1);
              return (
                <g key={d.id}>
                  <rect
                    x={x1}
                    y={y1}
                    width={zw}
                    height={zh}
                    fill={zoneColor}
                    fillOpacity={zoneOpacity(zoneColor, selected)}
                    style={{
                      pointerEvents: fillHit ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {selected && (
                    <rect
                      x={x1}
                      y={y1}
                      width={zw}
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
                    pointerEvents: fillHit ? "all" : "none",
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
              const levelY = FIB_LEVELS.filter((l) => !d.hiddenLevels?.includes(l.level))
                .map((l) => ({
                  ...l,
                  price: d.b.price + (d.a.price - d.b.price) * l.level,
                }))
                .map((l) => ({ ...l, y: series.priceToCoordinate(l.price) }));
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
                        fillOpacity={d.noFill ? 0 : 0.12}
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

            // Plain numbers (already checked above) so callbacks below keep them.
            const [ax, ay, bx, by] = [a.x, a.y, b.x, b.y];

            if (
              d.type === "arrow" ||
              d.type === "arrowmarker" ||
              d.type === "circle" ||
              d.type === "ellipse" ||
              d.type === "pricenote" ||
              d.type === "callout"
            ) {
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              const body = {
                style: {
                  pointerEvents: interactive ? "all" : "none",
                  cursor: interactive ? "move" : undefined,
                } as React.CSSProperties,
                onPointerDown: (e: React.PointerEvent) => startDrag(e, d, "move"),
              };
              const lineHit = (
                <line
                  x1={ax}
                  y1={ay}
                  x2={bx}
                  y2={by}
                  stroke="transparent"
                  strokeWidth={10}
                  style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                  onPointerDown={(e) => startDrag(e, d, "move")}
                />
              );
              if (d.type === "arrow") {
                const ang = Math.atan2(by - ay, bx - ax);
                const head = (o: number) =>
                  `${bx - 11 * Math.cos(ang + o)},${by - 11 * Math.sin(ang + o)}`;
                return (
                  <g key={d.id}>
                    {lineHit}
                    <line
                      x1={ax}
                      y1={ay}
                      x2={bx}
                      y2={by}
                      stroke={st.color}
                      strokeWidth={sw}
                      strokeDasharray={dashArray(st.dash, sw)}
                      style={{ pointerEvents: "none" }}
                    />
                    <polygon
                      points={`${head(0.4)} ${bx},${by} ${head(-0.4)}`}
                      fill={st.color}
                      style={{ pointerEvents: "none" }}
                    />
                    {handles}
                  </g>
                );
              }
              if (d.type === "arrowmarker") {
                // A solid, chunky arrow from a (tail) to b (tip).
                const poly = toPoints(
                  arrowMarkerPoints({ x: ax, y: ay }, { x: bx, y: by }, st.width),
                );
                return (
                  <g key={d.id}>
                    <polygon points={poly} fill={st.color} {...body} />
                    {handles}
                  </g>
                );
              }
              if (d.type === "circle" || d.type === "ellipse") {
                const circle = d.type === "circle";
                const r = Math.hypot(bx - ax, by - ay);
                return (
                  <g key={d.id}>
                    <ellipse
                      cx={circle ? ax : (ax + bx) / 2}
                      cy={circle ? ay : (ay + by) / 2}
                      rx={circle ? r : Math.abs(bx - ax) / 2}
                      ry={circle ? r : Math.abs(by - ay) / 2}
                      fill={st.color}
                      fillOpacity={d.noFill ? 0 : 0.1}
                      stroke={st.color}
                      strokeWidth={sw}
                      strokeDasharray={dashArray(st.dash, sw)}
                      {...body}
                    />
                    {handles}
                  </g>
                );
              }
              // price note and callout: a pointer line from a to a label at b
              const text = d.type === "callout" ? d.text : formatQuote(d.a.price);
              const w = Math.min(260, Math.max(50, text.length * 6.8 + 16));
              return (
                <g key={d.id}>
                  {lineHit}
                  <line
                    x1={ax}
                    y1={ay}
                    x2={bx}
                    y2={by}
                    stroke={st.color}
                    strokeWidth={1}
                    style={{ pointerEvents: "none" }}
                  />
                  <circle cx={ax} cy={ay} r={3} fill={st.color} style={{ pointerEvents: "none" }} />
                  {text && (
                    <g>
                      <rect
                        x={bx - w / 2}
                        y={by - 13}
                        width={w}
                        height={26}
                        rx={4}
                        fill={d.type === "callout" ? st.color : "var(--color-surface)"}
                        stroke={st.color}
                        {...body}
                      />
                      <text
                        x={bx}
                        y={by + 4}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={500}
                        fill={d.type === "callout" ? "#fff" : st.color}
                        className="tabular"
                        style={{ pointerEvents: "none" }}
                      >
                        {text.length > 38 ? text.slice(0, 37) + "…" : text}
                      </text>
                    </g>
                  )}
                  {handles}
                </g>
              );
            }

            if (
              (d.type === "triangle" ||
                d.type === "curve" ||
                d.type === "rotrect" ||
                d.type === "arc") &&
              "c" in d
            ) {
              const c = xy(d.c);
              if (c.x === null || c.y === null) return null;
              const [pa, pb, pc] = [
                { x: ax, y: ay },
                { x: bx, y: by },
                { x: c.x, y: c.y },
              ];
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              const filled = d.type !== "curve";
              let shape: string;
              if (d.type === "triangle") shape = `M ${ax} ${ay} L ${bx} ${by} L ${c.x} ${c.y} Z`;
              else if (d.type === "rotrect") {
                // a-b is one side; c sets how wide the box is (square to a-b).
                shape = toClosedPath(rotatedRectCorners(pa, pb, pc));
              } else {
                // curve / arc pass through c halfway along
                const q = d.type === "arc" ? controlThrough(pa, pb, pc) : pc;
                const ctl = `${q.x} ${q.y}`;
                shape = `M ${ax} ${ay} Q ${ctl} ${bx} ${by}${d.type === "arc" ? " Z" : ""}`;
              }
              return (
                <g key={d.id}>
                  <path
                    d={shape}
                    fill={filled ? st.color : "none"}
                    fillOpacity={d.noFill ? 0 : 0.1}
                    stroke={st.color}
                    strokeWidth={sw}
                    strokeDasharray={dashArray(st.dash, sw)}
                    style={{
                      pointerEvents: interactive ? (filled ? "all" : "stroke") : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {d.type === "curve" && (
                    <path
                      d={shape}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={10}
                      style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                      onPointerDown={(e) => startDrag(e, d, "move")}
                    />
                  )}
                  {handles}
                  {selected && interactive && (
                    <Handle x={c.x} y={c.y} onDown={(e) => startDrag(e, d, "c")} />
                  )}
                </g>
              );
            }

            if (d.type === "measuredmove") {
              // Move measurer: the measured box, plus a dashed line where the same
              // move ends from wherever you drag it (b), tagged with that price.
              const yEnd = by;
              return (
                <g key={d.id}>
                  <rect
                    x={Math.min(ax, bx)}
                    y={Math.min(ay, by)}
                    width={Math.max(4, Math.abs(bx - ax))}
                    height={Math.max(4, Math.abs(by - ay))}
                    fill="transparent"
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {renderMeasure(d, "price")}
                  <line
                    x1={Math.max(ax, bx)}
                    x2={width}
                    y1={yEnd}
                    y2={yEnd}
                    stroke={COLOR}
                    strokeWidth={1}
                    strokeDasharray="5 4"
                    style={{ pointerEvents: "none" }}
                  />
                  <text
                    x={Math.max(ax, bx) + 6}
                    y={yEnd - 5}
                    fontSize={11}
                    fontWeight={600}
                    fill={COLOR}
                    className="tabular"
                    style={{ pointerEvents: "none" }}
                  >
                    Same move ends at {formatQuote(d.b.price)}
                  </text>
                  {handles}
                </g>
              );
            }

            if (d.type === "pricerange" || d.type === "daterange" || d.type === "dprange") {
              return (
                <g key={d.id}>
                  <rect
                    x={Math.min(ax, bx)}
                    y={Math.min(ay, by)}
                    width={Math.max(4, Math.abs(bx - ax))}
                    height={Math.max(4, Math.abs(by - ay))}
                    fill="transparent"
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {renderMeasure(
                    d,
                    d.type === "pricerange" ? "price" : d.type === "daterange" ? "date" : "both",
                  )}
                  {handles}
                </g>
              );
            }

            if (d.type === "vprofile") {
              const t0 = Math.min(d.a.time, d.b.time);
              const t1 = Math.max(d.a.time, d.b.time);
              const range = bars.filter((k) => k.time >= t0 && k.time <= t1);
              return (
                <g key={d.id}>
                  {profile(d, range, Math.min(ax, bx), Math.max(ax, bx), selected)}
                  {handles}
                </g>
              );
            }

            if (d.type === "forecast") {
              // Position forecast: where you think price goes, with the move and bar count.
              const rising = d.b.price >= d.a.price;
              const col = rising ? "#089981" : TV_LOSS;
              const change = d.b.price - d.a.price;
              const pct = (change / d.a.price) * 100;
              const count = Math.round(Math.abs(toLogical(d.b.time) - toLogical(d.a.time)));
              const ang = Math.atan2(by - ay, bx - ax);
              const head = (o: number) =>
                `${bx - 9 * Math.cos(ang + o)},${by - 9 * Math.sin(ang + o)}`;
              const label = [
                `${change >= 0 ? "+" : "−"}${formatQuote(Math.abs(change))} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)`,
                `in ${count} bars`,
              ];
              const lw = Math.max(...label.map((l) => l.length)) * 6.6 + 16;
              const ly = rising ? by - 44 : by + 8;
              return (
                <g key={d.id}>
                  <line
                    x1={ax}
                    y1={ay}
                    x2={bx}
                    y2={by}
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  <g style={{ pointerEvents: "none" }}>
                    <line
                      x1={ax}
                      y1={ay}
                      x2={bx}
                      y2={by}
                      stroke={col}
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                    />
                    <polyline
                      points={`${head(0.45)} ${bx},${by} ${head(-0.45)}`}
                      fill="none"
                      stroke={col}
                      strokeWidth={1.5}
                    />
                    <circle cx={ax} cy={ay} r={3.5} fill={col} />
                    <rect x={bx - lw / 2} y={ly} width={lw} height={36} rx={3} fill={col} />
                    {label.map((l, i) => (
                      <text
                        key={i}
                        x={bx}
                        y={ly + 15 + i * 14}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={500}
                        fill="#fff"
                        className="tabular"
                      >
                        {l}
                      </text>
                    ))}
                  </g>
                  {handles}
                </g>
              );
            }

            if (d.type === "barspattern" || d.type === "ghost") {
              let rows: { time: number; o: number; h: number; l: number; c: number }[];
              if (d.type === "barspattern") {
                rows = d.pattern.map(([o, h, l, c], i) => ({
                  time: d.a.time + i * step,
                  o: d.a.price * o,
                  h: d.a.price * h,
                  l: d.a.price * l,
                  c: d.a.price * c,
                }));
              } else {
                // Ghost feed: sketched candles from a to b, same shape every render.
                const count = Math.max(2, Math.round(Math.abs(d.b.time - d.a.time) / step));
                const dir = d.b.time >= d.a.time ? 1 : -1;
                let seed = [...d.id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
                const rand = () => {
                  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                  return seed / 0x7fffffff;
                };
                const move = d.b.price - d.a.price;
                const noise = Math.abs(move) / count + d.a.price * 0.0006;
                let prev = d.a.price;
                rows = [];
                for (let i = 1; i <= count; i++) {
                  const target = d.a.price + (move * i) / count;
                  const c = i === count ? d.b.price : target + (rand() - 0.5) * noise * 2;
                  rows.push({
                    time: d.a.time + dir * i * step,
                    o: prev,
                    h: Math.max(prev, c) + rand() * noise * 0.6,
                    l: Math.min(prev, c) - rand() * noise * 0.6,
                    c,
                  });
                  prev = c;
                }
              }
              const xs = rows.map((r) => timeToX(r.time)).filter((x) => x !== null) as number[];
              const ys = rows
                .flatMap((r) => [series.priceToCoordinate(r.h), series.priceToCoordinate(r.l)])
                .filter((y) => y !== null) as number[];
              if (!xs.length || !ys.length) return null;
              const bx0 = Math.min(...xs) - candleWidth;
              const by0 = Math.min(...ys);
              return (
                <g key={d.id}>
                  <rect
                    x={bx0}
                    y={by0}
                    width={Math.max(...xs) + candleWidth - bx0}
                    height={Math.max(...ys) - by0}
                    fill={selected ? "#2962ff" : "transparent"}
                    fillOpacity={0.06}
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {ghostCandles(rows)}
                  {d.type === "ghost"
                    ? handles
                    : selected &&
                      interactive && (
                        <Handle x={ax} y={ay} onDown={(e) => startDrag(e, d, "move")} />
                      )}
                </g>
              );
            }

            if (d.type === "sector" && "c" in d) {
              const c = xy(d.c);
              if (c.x === null || c.y === null) return null;
              const r = Math.hypot(bx - ax, by - ay);
              const a0 = Math.atan2(by - ay, bx - ax);
              const a1 = Math.atan2(c.y - ay, c.x - ax);
              let delta = a1 - a0;
              while (delta > Math.PI) delta -= 2 * Math.PI;
              while (delta < -Math.PI) delta += 2 * Math.PI;
              const ex = ax + r * Math.cos(a1);
              const ey = ay + r * Math.sin(a1);
              const st = styleOf(d);
              return (
                <g key={d.id}>
                  <path
                    d={`M ${ax} ${ay} L ${bx} ${by} A ${r} ${r} 0 0 ${delta > 0 ? 1 : 0} ${ex} ${ey} Z`}
                    fill={st.color}
                    fillOpacity={d.noFill ? 0 : 0.12}
                    stroke={st.color}
                    strokeWidth={st.width}
                    strokeDasharray={dashArray(st.dash, st.width)}
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {handles}
                  {selected && interactive && (
                    <Handle x={c.x} y={c.y} onDown={(e) => startDrag(e, d, "c")} />
                  )}
                </g>
              );
            }

            if ((d.type === "fibext" || d.type === "fibchannel") && "c" in d) {
              const c = xy(d.c);
              if (c.x === null || c.y === null) return null;
              const body = {
                style: {
                  pointerEvents: interactive ? "all" : "none",
                  cursor: interactive ? "move" : undefined,
                } as React.CSSProperties,
                onPointerDown: (e: React.PointerEvent) => startDrag(e, d, "move"),
              };
              const cHandle = selected && interactive && (
                <Handle x={c.x} y={c.y} onDown={(e) => startDrag(e, d, "c")} />
              );
              if (d.type === "fibext") {
                // Trend-based extension: the a-b move, projected again from c.
                const x1 = c.x;
                const x2 = c.x + Math.max(Math.abs(bx - ax), 60);
                const rows = FIB_EXT_LEVELS.filter((l) => !d.hiddenLevels?.includes(l)).map(
                  (level) => {
                    const price = d.c.price + (d.b.price - d.a.price) * level;
                    return {
                      level,
                      price,
                      y: series.priceToCoordinate(price),
                      color: fibColor(level),
                    };
                  },
                );
                return (
                  <g key={d.id}>
                    {rows.slice(0, -1).map((l, i) => {
                      const next = rows[i + 1];
                      if (l.y === null || next.y === null) return null;
                      return (
                        <rect
                          key={`band-${l.level}`}
                          x={x1}
                          y={Math.min(l.y, next.y)}
                          width={x2 - x1}
                          height={Math.abs(next.y - l.y)}
                          fill={next.color}
                          fillOpacity={d.noFill ? 0 : 0.12}
                          {...body}
                        />
                      );
                    })}
                    {rows.map((l) =>
                      l.y === null ? null : (
                        <g key={`lvl-${l.level}`} style={{ pointerEvents: "none" }}>
                          <line
                            x1={x1}
                            x2={x2}
                            y1={l.y}
                            y2={l.y}
                            stroke={l.color}
                            strokeWidth={1}
                          />
                          <text
                            x={x2 + 4}
                            y={l.y + 4}
                            fontSize={10.5}
                            fill={l.color}
                            className="tabular"
                          >
                            {l.level} ({formatQuote(l.price)})
                          </text>
                        </g>
                      ),
                    )}
                    <polyline
                      points={`${ax},${ay} ${bx},${by} ${c.x},${c.y}`}
                      fill="none"
                      stroke="#787b86"
                      strokeWidth={1}
                      strokeDasharray="4 3"
                      style={{ pointerEvents: "none" }}
                    />
                    {handles}
                    {cHandle}
                  </g>
                );
              }
              // Fib channel: copies of the a-b line, shifted by fib multiples of c's distance.
              const span = d.b.time - d.a.time || 1;
              const shift =
                d.c.price - (d.a.price + ((d.b.price - d.a.price) * (d.c.time - d.a.time)) / span);
              const rows = FIB_CHANNEL_LEVELS.filter((l) => !d.hiddenLevels?.includes(l)).map(
                (level) => ({
                  level,
                  color: fibColor(level),
                  y0: series.priceToCoordinate(d.a.price + shift * level),
                  y1: series.priceToCoordinate(d.b.price + shift * level),
                }),
              );
              const right = Math.max(ax, bx);
              return (
                <g key={d.id}>
                  {rows.slice(0, -1).map((l, i) => {
                    const next = rows[i + 1];
                    if ([l.y0, l.y1, next.y0, next.y1].some((v) => v === null)) return null;
                    return (
                      <polygon
                        key={`band-${l.level}`}
                        points={`${ax},${l.y0} ${bx},${l.y1} ${bx},${next.y1} ${ax},${next.y0}`}
                        fill={next.color}
                        fillOpacity={d.noFill ? 0 : 0.12}
                        {...body}
                      />
                    );
                  })}
                  {rows.map((l) =>
                    l.y0 === null || l.y1 === null ? null : (
                      <g key={`lvl-${l.level}`} style={{ pointerEvents: "none" }}>
                        <line
                          x1={ax}
                          y1={l.y0}
                          x2={bx}
                          y2={l.y1}
                          stroke={l.color}
                          strokeWidth={1}
                        />
                        <text
                          x={right + 4}
                          y={(bx >= ax ? l.y1 : l.y0) + 4}
                          fontSize={10.5}
                          fill={l.color}
                          className="tabular"
                        >
                          {l.level}
                        </text>
                      </g>
                    ),
                  )}
                  {handles}
                  {cHandle}
                </g>
              );
            }

            if (d.type === "fibtime") {
              // Fib time zones: when the next turn might come, counted in a-b lengths.
              const gap = d.b.time - d.a.time;
              return (
                <g key={d.id}>
                  {FIB_TIME_ZONES.filter((l) => !d.hiddenLevels?.includes(l)).map((n, i) => {
                    const x = timeToX(d.a.time + gap * n);
                    if (x === null) return null;
                    const col = TIME_ZONE_COLORS[i % TIME_ZONE_COLORS.length];
                    return (
                      <g key={n}>
                        <line
                          x1={x}
                          x2={x}
                          y1={0}
                          y2="100%"
                          stroke={col}
                          strokeWidth={1}
                          style={{ pointerEvents: "none" }}
                        />
                        <line
                          x1={x}
                          x2={x}
                          y1={0}
                          y2="100%"
                          stroke="transparent"
                          strokeWidth={10}
                          style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                          onPointerDown={(e) => startDrag(e, d, "move")}
                        />
                        <text
                          x={x + 4}
                          y={14}
                          fontSize={10.5}
                          fill={col}
                          className="tabular"
                          style={{ pointerEvents: "none" }}
                        >
                          {n}
                        </text>
                      </g>
                    );
                  })}
                  {handles}
                </g>
              );
            }

            if (d.type === "fibfan") {
              // Speed resistance fan: rays from a through fib fractions of the a-b rise.
              const dx = bx - ax || 1;
              const k = Math.max(1, ((dx > 0 ? width : 0) - ax) / dx);
              const rays = FIB_FAN_LEVELS.filter((l) => !d.hiddenLevels?.includes(l)).map(
                (level) => {
                  const ty = ay + (by - ay) * level;
                  return {
                    level,
                    ty,
                    ex: ax + dx * k,
                    ey: ay + (ty - ay) * k,
                    color: fibColor(level),
                  };
                },
              );
              return (
                <g key={d.id}>
                  {rays.slice(0, -1).map((r, i) => {
                    const next = rays[i + 1];
                    return (
                      <polygon
                        key={`band-${r.level}`}
                        points={`${ax},${ay} ${r.ex},${r.ey} ${next.ex},${next.ey}`}
                        fill={next.color}
                        fillOpacity={d.noFill ? 0 : 0.08}
                        style={{ pointerEvents: "none" }}
                      />
                    );
                  })}
                  {rays.map((r) => (
                    <g key={`ray-${r.level}`}>
                      <line
                        x1={ax}
                        y1={ay}
                        x2={r.ex}
                        y2={r.ey}
                        stroke={r.color}
                        strokeWidth={1}
                        style={{ pointerEvents: "none" }}
                      />
                      <line
                        x1={ax}
                        y1={ay}
                        x2={r.ex}
                        y2={r.ey}
                        stroke="transparent"
                        strokeWidth={10}
                        style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                        onPointerDown={(e) => startDrag(e, d, "move")}
                      />
                      <text
                        x={bx + 4}
                        y={r.ty - 3}
                        fontSize={10.5}
                        fill={r.color}
                        className="tabular"
                        style={{ pointerEvents: "none" }}
                      >
                        {r.level}
                      </text>
                    </g>
                  ))}
                  {handles}
                </g>
              );
            }

            if (d.type === "fibcircle" || d.type === "fibarc") {
              // Circles: centred on a. Arcs: half circles around b, on a's side.
              const radius = Math.hypot(bx - ax, by - ay);
              const circle = d.type === "fibcircle";
              const levels = (circle ? FIB_CIRCLE_LEVELS : FIB_ARC_LEVELS).filter(
                (l) => !d.hiddenLevels?.includes(l),
              );
              const cx = circle ? ax : bx;
              const cy = circle ? ay : by;
              const below = ay > by;
              const shape = (r: number) =>
                circle
                  ? `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`
                  : `M ${cx - r} ${cy} A ${r} ${r} 0 0 ${below ? 0 : 1} ${cx + r} ${cy}`;
              return (
                <g key={d.id}>
                  {levels.map((level) => {
                    const r = radius * level;
                    const color = fibColor(level);
                    return (
                      <g key={level}>
                        <path
                          d={shape(r)}
                          fill="none"
                          stroke={color}
                          strokeWidth={1}
                          style={{ pointerEvents: "none" }}
                        />
                        <path
                          d={shape(r)}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={10}
                          style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                          onPointerDown={(e) => startDrag(e, d, "move")}
                        />
                        <text
                          x={cx + 3}
                          y={!circle && below ? cy + r + 12 : cy - r - 3}
                          fontSize={10.5}
                          fill={color}
                          className="tabular"
                          style={{ pointerEvents: "none" }}
                        >
                          {level}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1={ax}
                    y1={ay}
                    x2={bx}
                    y2={by}
                    stroke="#787b86"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                    style={{ pointerEvents: "none" }}
                  />
                  {handles}
                </g>
              );
            }

            if (d.type === "regression") {
              // Least-squares line through the closes between the two points, ±2 std dev.
              const t0 = Math.min(d.a.time, d.b.time);
              const t1 = Math.max(d.a.time, d.b.time);
              const pts = bars.filter((k) => k.time >= t0 && k.time <= t1);
              if (pts.length < 2) return null;
              const m = pts.length;
              const xs = pts.map((_, k) => k);
              const mx = (m - 1) / 2;
              const my = pts.reduce((sum, k) => sum + k.close, 0) / m;
              let sxy = 0;
              let sxx = 0;
              xs.forEach((x, k) => {
                sxy += (x - mx) * (pts[k].close - my);
                sxx += (x - mx) ** 2;
              });
              const slope = sxx ? sxy / sxx : 0;
              const at = (k: number) => my + slope * (k - mx);
              const sd = Math.sqrt(
                pts.reduce((sum, k, idx) => sum + (k.close - at(idx)) ** 2, 0) / m,
              );
              const xA = timeToX(pts[0].time);
              const xB = timeToX(pts[m - 1].time);
              const y = (v: number) => series.priceToCoordinate(v);
              const yc0 = y(at(0));
              const yc1 = y(at(m - 1));
              const yu0 = y(at(0) + 2 * sd);
              const yu1 = y(at(m - 1) + 2 * sd);
              const yl0 = y(at(0) - 2 * sd);
              const yl1 = y(at(m - 1) - 2 * sd);
              if ([xA, xB, yc0, yc1, yu0, yu1, yl0, yl1].some((v) => v === null)) return null;
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              return (
                <g key={d.id}>
                  <polygon
                    points={`${xA},${yu0} ${xB},${yu1} ${xB},${yl1} ${xA},${yl0}`}
                    fill={st.color}
                    fillOpacity={d.noFill ? 0 : 0.08}
                    style={{
                      pointerEvents: interactive ? "all" : "none",
                      cursor: interactive ? "move" : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  <line x1={xA!} y1={yu0!} x2={xB!} y2={yu1!} stroke={st.color} strokeWidth={sw} />
                  <line x1={xA!} y1={yl0!} x2={xB!} y2={yl1!} stroke={st.color} strokeWidth={sw} />
                  <line
                    x1={xA!}
                    y1={yc0!}
                    x2={xB!}
                    y2={yc1!}
                    stroke={st.color}
                    strokeWidth={sw}
                    strokeDasharray="5 4"
                  />
                  {handles}
                </g>
              );
            }

            if (THREE_POINT.has(d.type) && "c" in d) {
              const c = xy(d.c);
              if (c.x === null || c.y === null) return null;
              const st = styleOf(d);
              const sw = st.width + (selected ? 0.5 : 0);
              const da = dashArray(st.dash, st.width);
              /** Point far along p -> q (lines that run on to the right). */
              const far = (p: { x: number; y: number }, q: { x: number; y: number }) => {
                const k = 5000 / (Math.hypot(q.x - p.x, q.y - p.y) || 1);
                return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
              };
              const ln = (
                p: { x: number; y: number },
                q: { x: number; y: number },
                extra?: object,
              ) => (
                <line
                  x1={p.x}
                  y1={p.y}
                  x2={q.x}
                  y2={q.y}
                  stroke={st.color}
                  strokeWidth={sw}
                  strokeDasharray={da}
                  {...extra}
                />
              );
              const poly = (ps: { x: number; y: number }[]) => (
                <polygon
                  points={ps.map((q) => `${q.x},${q.y}`).join(" ")}
                  fill={st.color}
                  fillOpacity={d.noFill ? 0 : 0.08}
                  style={{
                    pointerEvents: interactive ? "all" : "none",
                    cursor: interactive ? "move" : undefined,
                  }}
                  onPointerDown={(e) => startDrag(e, d, "move")}
                />
              );
              const A = { x: a.x, y: a.y };
              const B = { x: b.x, y: b.y };
              const C = { x: c.x, y: c.y };
              let body: React.ReactNode;
              if (d.type === "channel") {
                // parallel line through c (vertical offset from the a-b line)
                const onLine = B.x === A.x ? A.y : A.y + ((B.y - A.y) * (C.x - A.x)) / (B.x - A.x);
                const off = C.y - onLine;
                const A2 = { x: A.x, y: A.y + off };
                const B2 = { x: B.x, y: B.y + off };
                body = (
                  <>
                    {poly([A, B, B2, A2])}
                    {ln(A, B)}
                    {ln(A2, B2)}
                    {ln(
                      { x: A.x, y: A.y + off / 2 },
                      { x: B.x, y: B.y + off / 2 },
                      { strokeDasharray: "5 4", strokeWidth: 1 },
                    )}
                  </>
                );
              } else if (d.type === "flat") {
                const A2 = { x: A.x, y: C.y };
                const B2 = { x: B.x, y: C.y };
                body = (
                  <>
                    {poly([A, B, B2, A2])}
                    {ln(A, B)}
                    {ln(A2, B2)}
                  </>
                );
              } else if (d.type === "disjoint") {
                // second line starts level with c and mirrors the first line's slope
                const A2 = { x: A.x, y: C.y };
                const B2 = { x: B.x, y: C.y - (B.y - A.y) };
                body = (
                  <>
                    {poly([A, B, B2, A2])}
                    {ln(A, B)}
                    {ln(A2, B2)}
                  </>
                );
              } else {
                // Pitchforks: median line from the pivot through the middle of b-c,
                // with parallel tines through b and c. Schiff variants move the pivot.
                const P =
                  d.type === "schiff"
                    ? { x: A.x, y: (A.y + B.y) / 2 }
                    : d.type === "mschiff"
                      ? { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }
                      : A;
                const M = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 };
                const dir = { x: M.x - P.x, y: M.y - P.y };
                const Bf = far(B, { x: B.x + dir.x, y: B.y + dir.y });
                const Cf = far(C, { x: C.x + dir.x, y: C.y + dir.y });
                body = (
                  <>
                    {poly([B, Bf, Cf, C])}
                    {ln(P, far(P, M))}
                    {ln(B, Bf)}
                    {ln(C, Cf)}
                    {ln(B, C, { strokeWidth: 1 })}
                    {P !== A && ln(A, P, { strokeDasharray: "3 3", strokeWidth: 1 })}
                  </>
                );
              }
              return (
                <g key={d.id}>
                  {body}
                  {selected && interactive && (
                    <>
                      <Handle x={A.x} y={A.y} onDown={(e) => startDrag(e, d, "a")} />
                      <Handle x={B.x} y={B.y} onDown={(e) => startDrag(e, d, "b")} />
                      <Handle x={C.x} y={C.y} onDown={(e) => startDrag(e, d, "c")} />
                    </>
                  )}
                </g>
              );
            }

            if (LINE_TYPES.has(d.type)) {
              const st = styleOf(d);
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const far = 5000 / (Math.hypot(dx, dy) || 1); // extend well past the pane; clipped
              const p1 =
                d.type === "extended"
                  ? { x: a.x - dx * far, y: a.y - dy * far }
                  : { x: a.x, y: a.y };
              const p2 =
                d.type === "ray" || d.type === "extended"
                  ? { x: b.x + dx * far, y: b.y + dy * far }
                  : { x: b.x, y: b.y };
              const pb = d.b;
              let label: string | null = null;
              if (d.type === "infoline") {
                const change = pb.price - d.a.price;
                const pct = (change / d.a.price) * 100;
                const bars = Math.round((pb.time - d.a.time) / step);
                label = `${change >= 0 ? "+" : ""}${formatQuote(change)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%) · ${bars} bars`;
              }
              const deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
              return (
                <g key={d.id}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={st.color}
                    strokeWidth={st.width + (selected ? 0.5 : 0)}
                    strokeDasharray={dashArray(st.dash, st.width)}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: hit, cursor: interactive ? "move" : undefined }}
                    onPointerDown={(e) => startDrag(e, d, "move")}
                  />
                  {d.type === "angle" && (
                    <g style={{ pointerEvents: "none" }}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={a.x + 48}
                        y2={a.y}
                        stroke={st.color}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                      <path
                        d={`M ${a.x + 28} ${a.y} A 28 28 0 0 ${deg > 0 ? 0 : 1} ${a.x + 28 * Math.cos((deg * Math.PI) / 180)} ${a.y - 28 * Math.sin((deg * Math.PI) / 180)}`}
                        fill="none"
                        stroke={st.color}
                        strokeWidth={1}
                      />
                      <text
                        x={a.x + 54}
                        y={a.y + (deg > 0 ? -6 : 14)}
                        fontSize={11}
                        fill={st.color}
                        className="tabular"
                      >
                        {deg.toFixed(1)}°
                      </text>
                    </g>
                  )}
                  {label && (
                    <g
                      transform={`translate(${b.x + 8}, ${b.y - 10})`}
                      style={{ pointerEvents: "none" }}
                    >
                      <rect
                        x={0}
                        y={-12}
                        width={label.length * 6.4 + 12}
                        height={20}
                        rx={3}
                        fill={st.color}
                      />
                      <text x={6} y={2} fontSize={11} fill="#fff" className="tabular">
                        {label}
                      </text>
                    </g>
                  )}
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
                  fill={styleOf(d).color}
                  fillOpacity={0.1}
                  stroke={styleOf(d).color}
                  strokeWidth={styleOf(d).width + (selected ? 0.5 : 0)}
                  strokeDasharray={dashArray(styleOf(d).dash, styleOf(d).width)}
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
          {shapes.map((d) => {
            if (!d.label || d.type === "text") return null;
            const pa = xy(d.a);
            const pb = "b" in d ? xy(d.b) : pa;
            if (pa.x === null || pa.y === null || pb.x === null || pb.y === null) return null;
            return (
              <text
                key={`label-${d.id}`}
                x={(pa.x + pb.x) / 2}
                y={Math.min(pa.y, pb.y) - 6}
                textAnchor="middle"
                fontSize={12}
                fontWeight={500}
                fill={styleOf(d).color}
                style={{ pointerEvents: "none" }}
              >
                {d.label}
              </text>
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
      {(() => {
        // Style bar above the chart for the selected drawing (like TradingView's).
        const sel = drawings.find((d) => d.id === selectedId);
        if (!sel || !interactive) return null;
        const st = styleOf(sel);
        const styleable = STYLEABLE.has(sel.type);
        const zone = ZONE_TYPES.has(sel.type);
        // Zones only take a colour (no line width or dashes).
        const colorable = styleable || zone;
        if (zone) st.color = sel.color ?? ZONE_DEFAULT[sel.type];
        const patchSel = (patch: Partial<Drawing>) =>
          setDrawings(
            getDrawings(drawn).map((x) => (x.id === sel.id ? ({ ...x, ...patch } as Drawing) : x)),
          );
        const reorder = (toFront: boolean) => {
          const list = getDrawings(drawn);
          const me = list.find((x) => x.id === sel.id);
          if (!me) return;
          const rest = list.filter((x) => x.id !== sel.id);
          setDrawings(toFront ? [...rest, me] : [me, ...rest]);
        };
        const clone = () => {
          const shift = (pt: DrawingPoint) => ({ time: pt.time + step * 5, price: pt.price });
          const copy = { ...sel, id: newDrawingId(), locked: false } as Drawing & {
            a: DrawingPoint;
            b?: DrawingPoint;
            c?: DrawingPoint;
          };
          copy.a = shift(copy.a);
          if (copy.b) copy.b = shift(copy.b);
          if (copy.c) copy.c = shift(copy.c);
          setDrawings([...getDrawings(drawn), copy]);
          onSelect(copy.id);
        };
        const update = (patch: DrawingStyle) => {
          setDrawings(getDrawings(drawn).map((x) => (x.id === sel.id ? { ...x, ...patch } : x)));
          // A zone's colour stays with zones; new lines keep the style you use for lines.
          if (!zone) saveLastStyle({ ...st, ...patch });
          else if (patch.color) saveZoneColor(sel.type, patch.color);
        };
        const btn = "grid h-7 min-w-7 place-items-center rounded-md px-1 hover:bg-foreground/5";
        return (
          <div
            role="toolbar"
            aria-label="Drawing style"
            className="border-border bg-surface absolute top-2 right-2 z-30 flex items-center gap-0.5 rounded-lg border p-1 shadow-lg"
            style={{ pointerEvents: "auto" }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {colorable &&
              SWATCHES.map((c) => (
                <button
                  key={c.color}
                  type="button"
                  title={c.name}
                  aria-label={`${c.name} colour`}
                  aria-pressed={st.color === c.color}
                  onClick={() => update({ color: c.color })}
                  className={btn}
                >
                  <span
                    className={
                      "border-foreground/20 block size-4 rounded-full border" +
                      (st.color === c.color ? " ring-brand ring-2 ring-offset-1" : "")
                    }
                    style={{ background: c.color }}
                  />
                </button>
              ))}
            {colorable && (
              <label className={btn + " cursor-pointer"} title="Any colour">
                <span
                  className="block size-4 rounded-full"
                  style={{
                    background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)",
                  }}
                />
                <input
                  type="color"
                  value={st.color}
                  onChange={(e) => update({ color: e.target.value })}
                  className="sr-only"
                  aria-label="Pick any colour"
                />
              </label>
            )}
            {styleable && sel.type !== "text" && (
              <>
                <span className="bg-border mx-1 h-5 w-px" aria-hidden />
                {[1, 1.5, 2, 3].map((w) => (
                  <button
                    key={w}
                    type="button"
                    title={`${w}px line`}
                    aria-pressed={st.width === w}
                    onClick={() => update({ width: w })}
                    className={btn + (st.width === w ? " bg-foreground/10" : "")}
                  >
                    <span className="bg-foreground block w-5 rounded" style={{ height: w }} />
                  </button>
                ))}
                <span className="bg-border mx-1 h-5 w-px" aria-hidden />
                {(["solid", "dashed", "dotted"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    title={`${k[0].toUpperCase()}${k.slice(1)} line`}
                    aria-pressed={st.dash === k}
                    onClick={() => update({ dash: k })}
                    className={btn + (st.dash === k ? " bg-foreground/10" : "")}
                  >
                    <svg width="20" height="6" aria-hidden>
                      <line
                        x1="0"
                        y1="3"
                        x2="20"
                        y2="3"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeDasharray={dashArray(k, 2)}
                      />
                    </svg>
                  </button>
                ))}
              </>
            )}
            {colorable && <span className="bg-border mx-1 h-5 w-px" aria-hidden />}
            <button
              type="button"
              title="Settings: style, text and exact prices"
              aria-label="Drawing settings"
              onClick={() => setSettings({ id: sel.id, tab: "style" })}
              className={btn}
            >
              <Settings2 className="size-4" />
            </button>
            <button
              type="button"
              title={
                sel.locked ? "Unlock: allow moving again" : "Lock: stop it being moved by accident"
              }
              aria-label={sel.locked ? "Unlock drawing" : "Lock drawing"}
              aria-pressed={!!sel.locked}
              onClick={() => patchSel({ locked: !sel.locked })}
              className={btn + (sel.locked ? " bg-foreground/10 text-brand-ink" : "")}
            >
              {sel.locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
            </button>
            {(sel.type === "zone" || sel.type === "supply") && (
              <button
                type="button"
                title={
                  sel.extend === false
                    ? "Stretch the zone to the right edge of the chart"
                    : "Stop at its own width (drag its right edge to change it)"
                }
                aria-label="Extend the zone to the right"
                aria-pressed={sel.extend !== false}
                onClick={() => patchSel({ extend: sel.extend === false })}
                className={btn + (sel.extend !== false ? " bg-foreground/10 text-brand-ink" : "")}
              >
                <MoveRight className="size-4" />
              </button>
            )}
            <button
              type="button"
              title="Clone: make a copy"
              aria-label="Clone drawing"
              onClick={clone}
              className={btn}
            >
              <Copy className="size-4" />
            </button>
            <button
              type="button"
              title="Bring to front"
              aria-label="Bring to front"
              onClick={() => reorder(true)}
              className={btn}
            >
              <BringToFront className="size-4" />
            </button>
            <button
              type="button"
              title="Send to back"
              aria-label="Send to back"
              onClick={() => reorder(false)}
              className={btn}
            >
              <SendToBack className="size-4" />
            </button>
            <span className="bg-border mx-1 h-5 w-px" aria-hidden />
            <button
              type="button"
              title="Delete drawing (Delete key)"
              aria-label="Delete drawing"
              onClick={() => {
                setDrawings(getDrawings(drawn).filter((x) => x.id !== sel.id));
                onSelect(null);
              }}
              className={btn + " text-muted hover:text-loss"}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden
              >
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
              </svg>
            </button>
          </div>
        );
      })()}
      {settings &&
        (() => {
          const d = drawings.find((x) => x.id === settings.id);
          if (!d) return null;
          const st = styleOf(d);
          const patch = (p: Partial<Drawing>) =>
            setDrawings(
              getDrawings(drawn).map((x) => (x.id === d.id ? ({ ...x, ...p } as Drawing) : x)),
            );
          const levels = FIB_LEVEL_SETS[d.type];
          const hidden = d.hiddenLevels ?? [];
          const points = (["a", "b", "c"] as const).filter((k) => k in d) as ("a" | "b" | "c")[];
          const pointName = { a: "Point 1", b: "Point 2", c: "Point 3" };
          const tabBtn = (id: "style" | "text" | "coords" | "visibility", label: string) => (
            <button
              type="button"
              onClick={() => setSettings({ id: d.id, tab: id })}
              className={
                "relative h-9 px-3 text-[12px] " +
                (settings.tab === id
                  ? "text-foreground font-semibold"
                  : "text-muted hover:text-foreground")
              }
            >
              {label}
              {settings.tab === id && (
                <span className="bg-brand absolute inset-x-3 bottom-0 h-0.5 rounded-full" />
              )}
            </button>
          );
          return (
            <div
              role="dialog"
              aria-label="Drawing settings"
              className="border-border bg-surface absolute top-12 right-2 z-40 w-80 rounded-lg border shadow-2xl"
              style={{ pointerEvents: "auto" }}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.key === "Escape" && setSettings(null)}
            >
              <div className="border-border flex items-center border-b pl-1">
                {tabBtn("style", "Style")}
                {tabBtn("text", "Text")}
                {tabBtn("coords", "Coordinates")}
                {tabBtn("visibility", "Visibility")}
                <button
                  type="button"
                  onClick={() => setSettings(null)}
                  aria-label="Close settings"
                  className="text-muted hover:text-foreground ml-auto grid size-9 place-items-center"
                >
                  ×
                </button>
              </div>
              <div className="max-h-80 space-y-3 overflow-y-auto p-3 text-[12px]">
                {settings.tab === "style" && (
                  <>
                    {STYLEABLE.has(d.type) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted w-14">Colour</span>
                        {SWATCHES.map((c) => (
                          <button
                            key={c.color}
                            type="button"
                            title={c.name}
                            aria-label={`${c.name} colour`}
                            onClick={() => patch({ color: c.color })}
                            className={
                              "border-foreground/20 size-5 rounded-full border" +
                              (st.color === c.color ? " ring-brand ring-2 ring-offset-1" : "")
                            }
                            style={{ background: c.color }}
                          />
                        ))}
                      </div>
                    )}
                    {levels && (
                      <div>
                        <p className="text-muted mb-1.5">Levels (untick to hide)</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {levels.map((lv) => (
                            <label key={lv} className="tabular flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={!hidden.includes(lv)}
                                onChange={(e) =>
                                  patch({
                                    hiddenLevels: e.target.checked
                                      ? hidden.filter((h) => h !== lv)
                                      : [...hidden, lv],
                                  })
                                }
                              />
                              {lv}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!d.noFill}
                        onChange={(e) => patch({ noFill: !e.target.checked })}
                      />
                      Background fill
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!!d.locked}
                        onChange={(e) => patch({ locked: e.target.checked })}
                      />
                      Lock (can&apos;t be moved by accident)
                    </label>
                  </>
                )}
                {settings.tab === "visibility" &&
                  (() => {
                    const all = TRADE_INTERVALS.map((i) => i.value as string);
                    const on = d.intervals ?? all;
                    const here = all.indexOf(interval ?? "");
                    const label = (v: string) =>
                      TRADE_INTERVALS.find((i) => i.value === v)?.label ?? v;
                    const set = (list: string[]) =>
                      patch({
                        intervals: list.length === all.length ? undefined : list,
                      } as Partial<Drawing>);
                    const quick = (text: string, list: string[]) => {
                      const active = list.length === on.length && list.every((v) => on.includes(v));
                      return (
                        <button
                          type="button"
                          onClick={() => set(list)}
                          aria-pressed={active}
                          className={
                            "h-7 rounded-md border px-2 text-[11.5px] " +
                            (active
                              ? "border-brand bg-brand/10 font-medium"
                              : "border-border hover:bg-foreground/5")
                          }
                        >
                          {text}
                        </button>
                      );
                    };
                    return (
                      <>
                        <p className="text-muted leading-snug">
                          Choose the timeframes this drawing shows on. A weekly level can stay on
                          every chart; a quick 5-minute line can stay off the daily.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {quick("All timeframes", all)}
                          {here >= 0 && quick(`Only ${label(interval!)}`, [interval!])}
                          {here >= 0 && quick(`${label(interval!)} and higher`, all.slice(here))}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {all.map((v) => (
                            <button
                              key={v}
                              type="button"
                              role="checkbox"
                              aria-checked={on.includes(v)}
                              onClick={() =>
                                set(
                                  on.includes(v)
                                    ? on.filter((x) => x !== v)
                                    : all.filter((x) => x === v || on.includes(x)),
                                )
                              }
                              className="flex items-center gap-1.5 text-left"
                            >
                              {/* White tick on amber (never a dark one). */}
                              <span
                                className={
                                  "grid size-3.5 shrink-0 place-items-center rounded-[3px] border " +
                                  (on.includes(v)
                                    ? "border-brand bg-brand text-white"
                                    : "border-foreground/30")
                                }
                              >
                                {on.includes(v) && <Check className="size-2.5" strokeWidth={3.5} />}
                              </span>
                              <span className={v === interval ? "font-semibold" : ""}>
                                {label(v)}
                              </span>
                            </button>
                          ))}
                        </div>
                        {interval && !on.includes(interval) && (
                          <p className="text-muted leading-snug">
                            Not shown on this {label(interval)} chart. It&apos;s still listed in the
                            object tree.
                          </p>
                        )}
                      </>
                    );
                  })()}
                {settings.tab === "text" && (
                  <label className="block">
                    <span className="text-muted mb-1 block">Text shown on the drawing</span>
                    <textarea
                      value={"text" in d ? d.text : (d.label ?? "")}
                      onChange={(e) =>
                        patch("text" in d ? { text: e.target.value } : { label: e.target.value })
                      }
                      rows={3}
                      placeholder="e.g. Weekly resistance"
                      className="border-border bg-surface focus:border-brand w-full rounded-md border p-2 outline-none"
                    />
                  </label>
                )}
                {settings.tab === "coords" &&
                  points.map((k) => {
                    const pt = (d as unknown as Record<string, DrawingPoint>)[k];
                    return (
                      <div key={k} className="flex items-center gap-2">
                        <span className="text-muted w-14">{pointName[k]}</span>
                        <input
                          type="number"
                          step="any"
                          defaultValue={pt.price}
                          aria-label={`${pointName[k]} price`}
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (v > 0) patch({ [k]: { ...pt, price: v } } as Partial<Drawing>);
                          }}
                          onKeyDown={(e) =>
                            e.key === "Enter" && (e.target as HTMLInputElement).blur()
                          }
                          className="border-border bg-surface tabular focus:border-brand h-8 w-28 rounded-md border px-2 outline-none"
                        />
                        <span className="text-muted tabular truncate text-[10.5px]">
                          {new Date(pt.time * 1000).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          );
        })()}
      {tool === "emoji" && (
        // The emoji to stick: pick one, then click the chart.
        <div
          role="radiogroup"
          aria-label="Emoji to stick on the chart"
          onPointerDown={(e) => e.stopPropagation()}
          className="border-border bg-surface absolute top-[72px] left-1/2 z-30 grid max-h-[232px] -translate-x-1/2 grid-cols-[repeat(12,2.25rem)] gap-0.5 overflow-y-auto overscroll-contain rounded-lg border p-1.5 shadow-md"
          style={{ cursor: "default" }}
        >
          {EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              role="radio"
              aria-checked={em === emoji}
              onClick={() => setEmoji(em)}
              aria-label={em}
              className={`grid size-9 place-items-center rounded-md ${em === emoji ? "bg-brand/15 ring-brand ring-1" : "hover:bg-foreground/5"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny static stickers */}
              <img src={emojiSrc(em)} alt="" className="size-7" draggable={false} />
            </button>
          ))}
        </div>
      )}
      {textEdit &&
        (() => {
          const note = drawings.find((d) => d.id === textEdit.id);
          if (!note || !("text" in note)) return null;
          const p = xy(note.type === "callout" ? note.b : note.a);
          if (p.x === null || p.y === null) return null;
          // Enter saves; Esc / empty text removes a new note, or keeps the old text.
          const finish = (save: boolean) => {
            const list = getDrawings(drawn);
            const value = textEdit.value.trim();
            if (save && value) {
              setDrawings(
                list.map((d) => (d.id === note.id ? ({ ...note, text: value } as Drawing) : d)),
              );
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
                id: box.id,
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
