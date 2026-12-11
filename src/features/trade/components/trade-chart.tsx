"use client";
/**
 * The Trade page's main chart: TradingView's open-source Lightweight Charts.
 *
 *   ┌ BTC/USD  64,123.45  +1.25%                 1m 5m 15m 1H 4H 1D ┐
 *   │ candles + volume, crosshair, price scale, scroll + zoom         │
 *   └──────────────────────────────────────────────────────────────────┘
 *
 * Data: history from Binance's public REST API, then the kline WebSocket for
 * live updates (the open candle moves with every trade; a new one starts when
 * the period rolls over). Switching symbol or timeframe reloads both.
 *
 * Theme: the canvas can't read CSS variables, so we read our tokens with
 * getComputedStyle and re-apply them whenever <html class> changes (dark/light).
 *
 * Two engines: the new Vela chart can stand in for Lightweight Charts here
 * (engine-pref.ts, off by default). It answers the same calls (vela-engine.ts),
 * so only creating the chart, loading candles and bar replay differ below.
 *
 * Licence / attribution (required by the library):
 *   TradingView Lightweight Charts™, Copyright 2023 TradingView, Inc.
 *   Licensed under the Apache License, Version 2.0 (https://www.tradingview.com/).
 * The library requires a link to https://www.tradingview.com/ on a page users
 * can see. It lives in the site footer ("Charts by TradingView", site-footer.tsx)
 * so the chart stays clean and the on-chart logo is off (`attributionLogo: false`).
 * Keep that footer link.
 */
import type { VelaEngine } from "@/features/charting/vela-engine";
import {
  readVelaStudies,
  VELA_INDICATORS_KEY,
  type VelaStudy,
} from "@/features/charting/vela-indicators";
import { useChartEngine } from "@/features/charting/engine-pref";
import { HoursShade, type HourBands } from "./hours-shade";
import {
  CandlestickSeries,
  ColorType,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type ISeriesApi,
  LineStyle,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Expand,
  ListTree,
  Maximize2,
  Minimize,
  Pause,
  Play,
  Redo2,
  Rewind,
  Scissors,
  SkipForward,
  Star,
  StepForward,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  WifiOff,
  Eye,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CandleStyleMenu, volumeBase } from "./candle-style";
import { ChartTypeMenu, IndicatorsMenu, StudyChips } from "./chart-studies-menus";
import { useChartStudies } from "./use-chart-studies";
import { ChartLoader } from "./chart-loader";
import { ChartContextMenu, type ChartMenuAction } from "./chart-context-menu";
import type { Bar } from "@/features/hunt/hunt";
import { rememberMoment } from "@/features/hunt/hunt-store";
import { addExample, MAX_EXAMPLES } from "@/features/plan/plan-store";
import { HuntEye } from "@/features/hunt/components/hunt-eye";
import {
  mergeDocs,
  toDocs,
  toolOf,
  velaToolFor,
  type ChartTool,
} from "@/features/charting/vela-drawings";
import { ObjectTree } from "./object-tree";
import { type ChartType } from "../chart-studies";
import { readIndicators } from "../indicators";
import {
  getDrawings,
  redoDrawings,
  saveDrawings,
  undoDrawings,
  useDrawingHistory,
  useDrawings,
  copiedDrawing,
  copyDrawing,
  placeCopy,
} from "../drawings-store";
import { useLocalPref } from "../use-local-pref";
import { confirmAction } from "./confirm-dialog";
import { DrawingLayer, type BoxLevels, type DrawTool } from "./drawing-layer";
import { DrawingToolbar, toolOfDrawing, FavoritesBar, type CursorStyle } from "./drawing-toolbar";
import { formatPercent, formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLiveTick, onLiveTicks, useLiveTick } from "@/features/market/live-store";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { useNow } from "@/features/plan/use-now";
import {
  BINANCE_WS_URL,
  forexOpen,
  isForex,
  TRADE_INTERVALS,
  bucketStart,
  intervalSpec,
  mergeCandles,
  normalizeInterval,
  type TradeInterval,
} from "@/features/market/symbols";

/** Candles of history to load. Plenty to scroll back through, still one request. */
const HISTORY = 500;

/**
 * The last candles each chart showed, kept on this device so a chart you've
 * opened before appears at once (then quietly catches up) instead of making
 * you wait on the network. A handful of charts only, newest first.
 */
const CACHE_KEY = "jaguar-candle-cache";
const CACHE_CHARTS = 8;
type CachedCandles = { key: string; rows: KlineRow[] };
function readCandleCache(key: string): KlineRow[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]") as CachedCandles[];
    const hit = all.find((c) => c.key === key);
    return hit && hit.rows.length ? hit.rows : null;
  } catch {
    return null;
  }
}
function writeCandleCache(key: string, rows: KlineRow[]) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]") as CachedCandles[];
    const next = [{ key, rows: rows.slice(-HISTORY) }, ...all.filter((c) => c.key !== key)];
    localStorage.setItem(CACHE_KEY, JSON.stringify(next.slice(0, CACHE_CHARTS)));
  } catch {
    // Storage full or blocked: the chart just loads from the network next time.
  }
}
/** Candles visible when a chart (re)loads; the rest is a scroll away. */
const VISIBLE = 120;
/** Empty space after the newest candle, in candles, so the chart doesn't feel cramped. */
const RIGHT_SPACE = 14;

type KlineRow = [number, string, string, string, string, string, ...unknown[]];
type KlineMessage = {
  E: number;
  k: { t: number; o: string; h: string; l: string; c: string; v: string };
};
/** One trade from Binance's trade stream (every single trade): price and trade time (ms). */
type AggTradeMessage = { p: string; T: number };

/**
 * `need` candles of history, newest last: one request, or several pages of
 * 1,000 going back in time (custom timeframes are built from smaller candles).
 */
async function loadHistory(
  symbol: string,
  interval: string,
  need: number,
  signal: AbortSignal,
): Promise<KlineRow[]> {
  let rows: KlineRow[] = [];
  let endTime: number | undefined;
  while (rows.length < need) {
    const limit = Math.min(1000, need - rows.length);
    const page = await fetchKlines<KlineRow>(
      klinesUrl(symbol, interval, { limit, ...(endTime !== undefined ? { endTime } : {}) }),
      signal,
    );
    const older = endTime === undefined ? page : page.filter((r) => r[0] < rows[0][0]);
    rows = [...older, ...rows];
    if (page.length < limit || !older.length) break;
    endTime = rows[0][0] - 1;
  }
  return rows;
}

/**
 * One horizontal line on the chart.
 *   style "ticket":   the order you're about to place (dashed, slightly faded)
 *   style "position": an open trade (solid, thicker)
 * Give it `onMove` to make it draggable; it's called with the new price.
 */
export type ChartLine = {
  id: string;
  price: number;
  kind: "entry" | "sl" | "tp" | "alert";
  style: "ticket" | "position";
  title: string;
  onMove?: (price: number) => void;
  /** Shows a small remove button on the line (price alerts). */
  onRemove?: () => void;
  /**
   * Who keeps its tag when tags would overlap (higher wins). Defaults:
   * open position 3, order ticket 2. Pending orders pass 1.
   */
  priority?: number;
};

/** Tags closer than this (px) would overlap: only the higher-priority one keeps its tag. */
const TAG_GAP = 18;

/**
 * Merge monthly candles into N-month candles aligned to the calendar
 * (3 -> quarters Jan/Apr/Jul/Oct, 6 -> Jan/Jul, 12 -> years), like TradingView.
 * Open = first month's open, close = last month's close, high/low = extremes,
 * volume = sum. Each merged candle is stamped with its period's first day (UTC).
 */
function mergeMonths(rows: KlineRow[], months: number): KlineRow[] {
  const out: KlineRow[] = [];
  let key = -1;
  for (const [t, o, h, l, c, v] of rows) {
    const d = new Date(t);
    const index = d.getUTCFullYear() * 12 + d.getUTCMonth();
    const k = Math.floor(index / months);
    if (k !== key) {
      key = k;
      const start = k * months;
      out.push([Date.UTC(Math.floor(start / 12), start % 12, 1), o, h, l, c, v]);
    } else {
      const last = out[out.length - 1];
      last[2] = String(Math.max(Number(last[2]), Number(h)));
      last[3] = String(Math.min(Number(last[3]), Number(l)));
      last[4] = c;
      last[5] = String(Number(last[5]) + Number(v));
    }
  }
  return out;
}

/** "#16a34a" + 0.4 -> "rgba(22, 163, 74, 0.4)" (the canvas needs real colours). */
export function withAlpha(hex: string, alpha: number) {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Our design tokens, resolved to real colour values for the canvas. */
export function readPalette(el: HTMLElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    surface: v("--color-surface"),
    foreground: v("--color-foreground"),
    muted: v("--color-muted"),
    border: v("--color-border"),
    profit: v("--color-profit"),
    loss: v("--color-loss"),
    brand: v("--color-brand"),
  };
}

type ChartProps = {
  /** Your best and worst hours (Mirror), shaded behind the candles. */
  hours?: HourBands | null;
  /**
   * Backtesting: show these past candles (the first `shown` of them) instead of
   * live prices. The backtest page moves `shown` forward; no live data, no
   * bar replay button, no date-range buttons.
   */
  backtest?: { bars: BacktestBar[]; shown: number };
  symbol: string; // e.g. "BTCUSDT"
  displayName: string; // e.g. "BTC/USD"
  interval: TradeInterval;
  onIntervalChange: (interval: TradeInterval) => void;
  /** Horizontal price lines: the order ticket's levels and open positions' levels. */
  lines?: ChartLine[];
  /** "Place on chart" tool: while set, the next click on the chart puts that level there. */
  placeMode?: PlaceKind | null;
  onPlaceModeChange?: (mode: PlaceKind | null) => void;
  onPlace?: (kind: PlaceKind, price: number) => void;
  /** Arrows / dots on candles, e.g. where a trade was entered and exited. */
  markers?: ChartMarker[];
  /** Scroll the chart to show this time span (ms); re-applied when `key` changes. */
  focusRange?: { key: string; from: number; to: number };
  /** A position box's "Use in order": fill the order panel with its levels. */
  onUseLevels?: (levels: BoxLevels) => void;
  /** $ risked per trade, for the position box's sizing labels. */
  riskAmount?: number;
  /** Live sell (bid) / buy (ask) prices for the SELL / BUY buttons on the chart. */
  quote?: { bid: number; ask: number };
  /** SELL / BUY on the chart: open the order panel on that side, as a market order. */
  onQuickTrade?: (side: "buy" | "sell") => void;
  /** Inactive pane of a multi-chart layout: no drawing tools column. */
  compact?: boolean;
  /**
   * The "BTC/USD · 5m  price  change" line at the top left. Off for a single
   * chart: the header's symbol box already says which market it is.
   */
  showLegend?: boolean;
  /** Extra controls at the right of the toolbar (the layout picker). */
  toolbarExtra?: React.ReactNode;
  /**
   * Hide the top bar (timeframes, undo, zoom...). The page then shows the
   * timeframes in its own header instead (see TimeframePicker).
   */
  toolbarHidden?: boolean;
  onToolbarHiddenChange?: (hidden: boolean) => void;
  /** Multi-chart: render the drawing tools column here (full height, left of all charts). */
  toolsSlot?: HTMLElement | null;
};

/** The chart, on the engine chosen on this device. Backtests stay on the old one for now. */
export function TradeChart(props: ChartProps) {
  const engine = useChartEngine();
  const vela = engine === "vela" && !props.backtest;
  return <ChartView key={vela ? "vela" : "classic"} {...props} vela={vela} />;
}

function ChartView({
  vela,
  symbol,
  displayName,
  interval,
  onIntervalChange,
  lines,
  placeMode = null,
  onPlaceModeChange,
  onPlace,
  markers,
  focusRange,
  onUseLevels,
  riskAmount,
  quote,
  onQuickTrade,
  compact = false,
  showLegend = true,
  toolbarExtra,
  toolbarHidden = false,
  onToolbarHiddenChange,
  toolsSlot,
  backtest,
  hours,
}: ChartProps & { vela: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const hoursShadeRef = useRef<HoursShade | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  /** The new engine, while it is the one in use. */
  const velaRef = useRef<VelaEngine | null>(null);
  const [liveStatus, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const backtestMode = backtest !== undefined;
  const status = backtestMode ? (backtest.bars.length ? "ready" : "loading") : liveStatus;
  /** Why the chart couldn't load, when we know (e.g. forex not connected yet). */
  const [problem, setProblem] = useState<string | null>(null);
  /** Showing saved candles while fresh ones load. */
  const [refreshing, setRefreshing] = useState(false);
  /** Fresh candles didn't come: the saved ones on screen may be out of date. */
  const [stale, setStale] = useState(false);
  // Forex trades Sunday 22:00 UTC to Friday 22:00 UTC; say so at the weekend.
  const now = useNow();
  const forexClosed = isForex(symbol) && now > 0 && !forexOpen(now);
  /** Bumped by "Try again" to reload the candles. */
  const [reloadKey, setReloadKey] = useState(0);
  /**
   * Bumped once the chart object exists. The candle loader waits for it, so it
   * can never run before the chart is created and then sit on "Loading" forever.
   */
  const [chartGen, setChartGen] = useState(0);

  // ---- Drawing tools (left column + overlay) ----
  const [drawTool, setDrawTool] = useState<ChartTool>("cursor");
  const history = useDrawingHistory(symbol);

  // ---- Bar replay (like TradingView): cut the chart at a past candle, then
  // reveal the later candles one by one, to practise a strategy as it played out.
  const [replayState, setReplay] = useState<Replay | null>(null);
  const replayKey = `${symbol}|${interval}`;
  // A replay belongs to one market + timeframe; switching away ends it.
  const replay = replayState?.key === replayKey ? replayState : null;
  const replayingRef = useRef(false);
  const [cutHover, setCutHover] = useState<{ x: number; y: number; axis: number } | null>(null);
  const [magnet, setMagnet] = useLocalPref<boolean>("jaguar-draw-magnet", false);
  // Candle colours (green & red, ash & black, white & black), same for every chart.
  const [candleStyle, setCandleStyle] = useLocalPref<string>("jaguar-candle-style", "color");
  const candleStyleRef = useRef(candleStyle);
  // Chart type (candles, Heikin Ashi, line...) and indicators, same for every chart.
  const [chartType, setChartType] = useLocalPref<string>("jaguar-chart-type", "candles");
  const [indicatorsRaw, setIndicatorsRaw] = useLocalPref<string>("jaguar-indicators", "");
  const indicators = readIndicators(indicatorsRaw);
  const setIndicators = (s: typeof indicators) => setIndicatorsRaw(JSON.stringify(s));
  // Vela's own indicators, when Vela draws the chart.
  const [velaStudiesRaw, setVelaStudiesRaw] = useLocalPref<string>(VELA_INDICATORS_KEY, "");
  const velaStudies = useMemo(() => readVelaStudies(velaStudiesRaw), [velaStudiesRaw]);
  const setVelaStudies = useCallback(
    (s: VelaStudy[]) => setVelaStudiesRaw(JSON.stringify(s)),
    [setVelaStudiesRaw],
  );
  // Date-range buttons (1D ... All): the range waiting for its candles to load.
  const rangeRef = useRef<RangeId | null>(null);
  const [activeRange, setActiveRange] = useState<RangeId | null>(null);
  function pickRange(id: RangeId) {
    const target = RANGES.find((r) => r.id === id)!.interval;
    setActiveRange(id);
    if (target === interval) {
      if (chartRef.current) showRange(chartRef.current, id);
    } else {
      rangeRef.current = id; // applied once the new timeframe's candles arrive
      onIntervalChange(target);
    }
  }
  // Volume bars at the bottom: off by default so the chart stays clean.
  const [showVolume, setShowVolume] = useLocalPref<boolean>("jaguar-show-volume", false);
  const [showHours, setShowHours] = useLocalPref<boolean>("jaguar-show-hours", true);
  const showVolumeRef = useRef(showVolume);
  const [cursorStyle, setCursorStyle] = useLocalPref<string>("jaguar-cursor-style", "cross");
  // Favourite tools (starred in the panels) and where their floating bar sits.
  const [favRaw, setFavRaw] = useLocalPref<string>("jaguar-draw-favorites", "");
  const favorites = favRaw ? favRaw.split(",") : [];
  const toggleFavorite = (key: string) => {
    // Starring a tool brings the favourites bar back if it was hidden.
    if (!favorites.includes(key)) setFavShown(true);
    setFavRaw(
      (favorites.includes(key) ? favorites.filter((k) => k !== key) : [...favorites, key]).join(
        ",",
      ),
    );
  };
  const [favShown, setFavShown] = useLocalPref<boolean>("jaguar-draw-favorites-shown", true);
  const [favPosRaw, setFavPosRaw] = useLocalPref<string>("jaguar-draw-favorites-pos", "");
  const favPos = favPosRaw ? (JSON.parse(favPosRaw) as { x: number; y: number }) : null;
  const [drawLocked, setDrawLocked] = useLocalPref<boolean>("jaguar-draw-locked", false);
  const [keepDrawing, setKeepDrawing] = useLocalPref<boolean>("jaguar-draw-keep", false);
  const [drawHidden, setDrawHidden] = useLocalPref<boolean>("jaguar-draw-hidden", false);
  const [selectedDrawing, setSelectedDrawing] = useState<string | null>(null);
  // Read by the right-click menu (a right-click on a drawing selects it just before).
  const selectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selectedDrawing;
  }, [selectedDrawing]);
  const [treeOpen, setTreeOpen] = useState(false);
  /** Right-click menu: where it opened and the price under the pointer. */
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    price: number;
    drawings: number;
    /** The drawing you right-clicked (selected), if any. */
    drawingId: string | null;
    canPaste: boolean;
    /** Open time (ms) of the candle under the pointer, if any. */
    time: number | null;
  } | null>(null);
  /** "Saved to Hunt" note after remembering a setup. */
  const [huntSaved, setHuntSaved] = useState<{ text: string; href?: string; link?: string } | null>(
    null,
  );

  // Ctrl+Z undoes the last drawing change, Ctrl+Y / Ctrl+Shift+Z redoes it
  // (not while typing in a box, where the keys belong to the text).
  useEffect(() => {
    if (compact) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const el = e.target;
      if (el instanceof Element && el.closest("input, textarea, select, [contenteditable='true']"))
        return;
      const k = e.key.toLowerCase();
      const redo = k === "y" || (k === "z" && e.shiftKey);
      if (k !== "z" && !redo) return;
      e.preventDefault();
      if (redo ? redoDrawings(symbol) : undoDrawings(symbol)) setSelectedDrawing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [symbol, compact]);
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
  async function deleteDrawings() {
    const list = getDrawings(symbol);
    if (selectedDrawing) {
      saveDrawings(
        symbol,
        list.filter((d) => d.id !== selectedDrawing),
      );
      setSelectedDrawing(null);
      return;
    }
    if (!list.length) return;
    const ok = await confirmAction({
      title: `Delete all ${list.length} drawings on ${displayName}?`,
      body: <>Trend lines, horizontal lines and rectangles on this market are removed.</>,
      confirmLabel: "Delete all",
      tone: "loss",
    });
    if (ok) saveDrawings(symbol, []);
  }
  const tick = useLiveTick(symbol);

  // ---- Vela's drawing tools: our icons pick them up, our list keeps what they draw ----
  const [savedDrawings] = useDrawings(symbol);
  const velaTool = vela ? velaToolFor(drawTool) : null;
  /** What Vela is showing, so a change it made itself isn't sent back to it. */
  const velaShown = useRef("");
  const velaSymbol = useRef(symbol);
  useEffect(() => {
    const tools = velaRef.current?.drawings;
    if (!tools) return;
    const docs = toDocs(savedDrawings, drawHidden);
    const key = symbol + JSON.stringify(docs);
    velaSymbol.current = symbol;
    if (velaShown.current === key) return;
    velaShown.current = key;
    tools.show(docs);
    if (docs.some((d) => d.id === selectedRef.current)) tools.select(selectedRef.current);
  }, [savedDrawings, drawHidden, symbol, chartGen]);
  useEffect(() => {
    velaRef.current?.drawings.listen({
      changed: (docs) => {
        const market = velaSymbol.current;
        const list = mergeDocs(getDrawings(market), docs, drawHidden);
        velaShown.current = market + JSON.stringify(toDocs(list, drawHidden));
        saveDrawings(market, list);
      },
      disarmed: () => setDrawTool("cursor"),
      selected: (id) => {
        // Nothing picked in Vela says nothing about a drawing of ours.
        const was = getDrawings(velaSymbol.current).find((d) => d.id === selectedRef.current);
        if (id === null && was && was.type !== "vela") return;
        selectedRef.current = id;
        setSelectedDrawing(id);
      },
    });
  }, [drawHidden, chartGen]);
  useEffect(() => {
    velaRef.current?.drawings.set({ magnet, keep: keepDrawing, locked: drawLocked });
  }, [magnet, keepDrawing, drawLocked, chartGen]);
  useEffect(() => {
    velaRef.current?.drawings.arm(drawTool === "eraser" ? "eraser" : velaTool);
  }, [drawTool, velaTool, chartGen]);
  useEffect(() => {
    const ours = !getDrawings(symbol).some((d) => d.id === selectedDrawing && d.type === "vela");
    velaRef.current?.drawings.select(ours ? null : selectedDrawing);
  }, [selectedDrawing, symbol, chartGen]);
  // Esc puts Vela's tool down (our own layer does the same for its tools).
  useEffect(() => {
    if (!velaTool) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawTool("cursor");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [velaTool]);
  /** Our own layer never sees a tool Vela is holding. */
  const ownTool: DrawTool =
    velaTool || drawTool.startsWith("vela:") ? "cursor" : (drawTool as DrawTool);

  // ---- The new engine: the same parts, made by Vela (it keeps its own theme) ----
  const firstMarket = useRef({ symbol, interval });
  useEffect(() => {
    firstMarket.current = { symbol, interval };
  }, [symbol, interval]);
  const velaLoads = vela ? reloadKey : 0; // "Try again" builds it afresh
  useEffect(() => {
    const el = containerRef.current;
    if (!vela || !el) return;
    let gone = false;
    let made: VelaEngine | null = null;
    import("@/features/charting/vela-engine")
      .then(({ createVelaEngine }) => (gone ? null : createVelaEngine(el, firstMarket.current)))
      .then((engine) => {
        if (!engine) return;
        if (gone) return engine.destroy();
        made = engine;
        velaRef.current = engine;
        velaShown.current = "";
        const shade = new HoursShade();
        engine.candles.attachPrimitive(shade);
        hoursShadeRef.current = shade;
        markersRef.current = engine.markers;
        chartRef.current = engine.chart;
        candlesRef.current = engine.candles;
        volumeRef.current = engine.volume;
        engine.volume.applyOptions({ visible: showVolumeRef.current });
        setChartGen((g) => g + 1);
      })
      .catch((error: unknown) => {
        console.error("[chart] the new chart didn't start:", error);
        if (!gone) setStatus("error");
      });
    return () => {
      gone = true;
      velaRef.current = null;
      chartRef.current = candlesRef.current = volumeRef.current = null;
      markersRef.current = null;
      hoursShadeRef.current = null;
      made?.destroy();
    };
  }, [vela, velaLoads]);

  // ---- Create the chart once; keep its colours in sync with the theme ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el || vela) return;

    const chart = createChart(el, {
      autoSize: true, // follows the container's size (ResizeObserver)
      // Logo off: the required TradingView link lives in the footer bar instead (see ChartClock).
      layout: { attributionLogo: false },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
    });
    const candles = chart.addSeries(CandlestickSeries, { borderVisible: false });
    const volume = chart.addSeries(HistogramSeries, {
      visible: showVolumeRef.current,
      priceScaleId: "", // its own overlay scale...
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); // ...in the bottom 18%

    const applyTheme = () => {
      const p = readPalette(el);
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: p.surface },
          textColor: p.muted,
          fontFamily: getComputedStyle(el).fontFamily,
        },
        grid: {
          vertLines: { color: withAlpha(p.foreground, 0.05) },
          horzLines: { color: withAlpha(p.foreground, 0.05) },
        },
        crosshair: {
          vertLine: { labelBackgroundColor: p.foreground },
          horzLine: { labelBackgroundColor: p.foreground },
        },
      });
    };
    applyTheme();
    const observer = new MutationObserver(applyTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const shade = new HoursShade();
    candles.attachPrimitive(shade);
    hoursShadeRef.current = shade;
    markersRef.current = createSeriesMarkers(candles, []);
    chartRef.current = chart;
    candlesRef.current = candles;
    volumeRef.current = volume;
    setChartGen((g) => g + 1);
    return () => {
      observer.disconnect();
      // Let a paint the chart already queued finish first, or it throws
      // "Object is disposed" when you leave the page.
      requestAnimationFrame(() => chart.remove());
      chartRef.current = candlesRef.current = volumeRef.current = null;
    };
  }, [vela]);

  // ---- Candle colours: recolour candles and volume when the style changes ----
  useEffect(() => {
    candleStyleRef.current = candleStyle;
    const el = containerRef.current;
    if (!el || !candlesRef.current) return;
    const p = readPalette(el);
    if (velaRef.current)
      return velaRef.current.setVolumeColors(
        withAlpha(volumeBase(candleStyle, p, true), 0.35),
        withAlpha(volumeBase(candleStyle, p, false), 0.35),
      );
    const candles = candlesRef.current.data() as { time: Time; open?: number; close?: number }[];
    const volume = volumeRef.current;
    if (volume) {
      const bars = volume.data() as { time: Time; value?: number }[];
      const dir = new Map(candles.map((c) => [c.time, (c.close ?? 0) >= (c.open ?? 0)]));
      volume.setData(
        bars.map((b) => ({
          time: b.time,
          value: b.value ?? 0,
          color: withAlpha(volumeBase(candleStyle, p, dir.get(b.time) ?? true), 0.35),
        })),
      );
    }
  }, [candleStyle, chartGen]);

  // Chart type + indicators (they also set the candles' own colours).
  useChartStudies({
    chartRef,
    candlesRef,
    volumeRef,
    containerRef,
    chartGen,
    chartType: chartType as ChartType,
    candleStyle,
    indicators,
  });

  useEffect(() => {
    velaRef.current?.setIndicators(velaStudies);
  }, [velaStudies, chartGen]);
  useEffect(() => {
    velaRef.current?.onIndicators(setVelaStudies);
  }, [setVelaStudies, chartGen]);

  useEffect(() => {
    showVolumeRef.current = showVolume;
    volumeRef.current?.applyOptions({ visible: showVolume });
  }, [showVolume, chartGen]);

  // ---- Cursor style: Cross shows crosshair lines; Dot and Arrow hide them ----
  useEffect(() => {
    chartRef.current?.applyOptions({
      crosshair: { mode: cursorStyle === "cross" ? CrosshairMode.Normal : CrosshairMode.Hidden },
    });
  }, [cursorStyle, chartGen]);

  // ---- Backtesting: the page's past candles, revealed one at a time ----
  const btDrawnRef = useRef<{ bars: BacktestBar[] | null; shown: number }>({
    bars: null,
    shown: 0,
  });
  const btBars = backtest?.bars;
  const btShown = backtest?.shown ?? 0;
  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const volume = volumeRef.current;
    if (!btBars || !chart || !candles || !volume || !btBars.length) return;
    const el = containerRef.current;
    const palette = el ? readPalette(el) : null;
    const bar = (b: BacktestBar) => ({ ...b, time: b.time as UTCTimestamp });
    const vol = (b: BacktestBar) => ({
      time: b.time as UTCTimestamp,
      value: b.volume ?? 0,
      color: palette
        ? withAlpha(volumeBase(candleStyleRef.current, palette, b.close >= b.open), 0.35)
        : undefined,
    });
    const d = btDrawnRef.current;
    const shown = Math.max(1, Math.min(btShown, btBars.length));
    // Same history, just the last candle changed (a forming candle grew) and/or
    // one more revealed: update in place, keeping where the trader scrolled to.
    const sameStart =
      !!d.bars &&
      d.shown >= 1 &&
      (shown === d.shown || shown === d.shown + 1) &&
      btBars[0].time === d.bars[0]?.time &&
      btBars[d.shown - 1]?.time === d.bars[d.shown - 1]?.time;
    if (d.bars === btBars && shown === d.shown + 1) {
      candles.update(bar(btBars[shown - 1]));
      volume.update(vol(btBars[shown - 1]));
    } else if (d.bars !== btBars && sameStart) {
      candles.update(bar(btBars[d.shown - 1]));
      volume.update(vol(btBars[d.shown - 1]));
      if (shown === d.shown + 1) {
        candles.update(bar(btBars[shown - 1]));
        volume.update(vol(btBars[shown - 1]));
      }
    } else if (d.bars !== btBars || shown !== d.shown) {
      const decimals = priceDecimals(btBars[shown - 1].close);
      candles.applyOptions({
        priceFormat: { type: "price", precision: decimals, minMove: 1 / 10 ** decimals },
      });
      candles.setData(btBars.slice(0, shown).map(bar));
      volume.setData(btBars.slice(0, shown).map(vol));
      chart
        .timeScale()
        .setVisibleLogicalRange({ from: shown - VISIBLE * 0.75, to: shown + VISIBLE * 0.25 });
    }
    btDrawnRef.current = { bars: btBars, shown };
  }, [btBars, btShown, chartGen]);

  // ---- Load history, then stream live candles, for the current symbol + timeframe ----
  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const volume = volumeRef.current;
    if (!chart || !candles || !volume || backtestMode || velaRef.current) return;

    let cancelled = false;
    let lastTime = 0; // newest candle on the chart (ms); older WS messages are ignored
    let socket: WebSocket | null = null;
    let stopForex: (() => void) | null = null;
    let stopPlayback: (() => void) | null = null;
    const controller = new AbortController();
    setProblem(null);
    setStale(false);
    const cacheKey = `${symbol}|${interval}`;
    // Seen this chart before? Show those candles straight away; fresh ones replace them.
    const cached = readCandleCache(cacheKey);
    // No answer in 15 s: stop waiting and offer "Try again" instead of a blank chart
    // (or keep the saved candles up and say they may be out of date).
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        controller.abort();
        if (cached) setStale(true);
        else setStatus("error");
      }
    }, 15_000);

    const toBar = (t: number, o: string, h: string, l: string, c: string) => ({
      time: (t / 1000) as UTCTimestamp,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
    });
    // Volume bars tinted by direction, but faint: price is the star.
    const palette = readPalette(containerRef.current!);
    const toVolume = (t: number, o: string, c: string, v: string) => ({
      time: (t / 1000) as UTCTimestamp,
      value: Number(v),
      color: withAlpha(volumeBase(candleStyleRef.current, palette, Number(c) >= Number(o)), 0.35),
    });

    // Timeframes Binance doesn't have are built here from smaller candles:
    // 3M / 6M / 12M from monthly ones, custom ones (7m, 45m, 5s, 2D) from the
    // biggest ready-made candle that fits (1m, 15m, 1s, 1d).
    const spec = intervalSpec(interval) ?? intervalSpec("1h")!;
    const months = spec.months ?? 1;
    const apiInterval = spec.api;
    const merge =
      months > 1
        ? (r: KlineRow[]) => mergeMonths(r, months)
        : spec.factor > 1
          ? (r: KlineRow[]) => mergeCandles(r, spec.ms) as KlineRow[]
          : null;
    let baseRows: KlineRow[] = [];

    const range = rangeRef.current;
    rangeRef.current = null;
    /** Puts candles on the chart; the view is set the first time only. */
    let placed = false;
    const draw = (rows: KlineRow[]) => {
      const decimals = priceDecimals(Number(rows.at(-1)![4]));
      candles.applyOptions({
        priceFormat: { type: "price", precision: decimals, minMove: 1 / 10 ** decimals },
      });
      candles.setData(rows.map(([t, o, h, l, c]) => toBar(t, o, h, l, c)));
      volume.setData(rows.map(([t, o, , , c, v]) => toVolume(t, o, c, v)));
      if (!placed) {
        if (range) showRange(chart, range);
        else
          chart
            .timeScale()
            .setVisibleLogicalRange({ from: rows.length - VISIBLE, to: rows.length + RIGHT_SPACE });
      }
      placed = true;
    };
    if (cached) draw(cached);
    setStatus(cached ? "ready" : "loading");
    setRefreshing(!!cached);

    // History: Binance for crypto, our /api/forex/candles (Yahoo Finance) for forex.
    // Custom timeframes need more of the smaller candles: up to 4 pages of 1,000.
    const need = merge && months === 1 ? Math.min(4000, HISTORY * spec.factor) : HISTORY;
    loadHistory(symbol, apiInterval, need, controller.signal)
      .then((raw) => {
        window.clearTimeout(timeout);
        if (cancelled) return;
        if (raw.length === 0) throw new Error("No candles");
        baseRows = raw;
        const rows = merge ? merge(raw) : raw;
        draw(rows);
        writeCandleCache(cacheKey, rows);
        lastTime = rows.at(-1)![0];
        setStatus("ready");
        setRefreshing(false);

        // Live updates start once history is on the chart. Two streams on one
        // socket: the candle stream (exact OHLC + volume, but only every ~2 s)
        // and every single trade, which moves the last candle in real time
        // like TradingView instead of in 2-second jumps.
        const lastRow = rows.at(-1)!;
        let bar = {
          time: lastRow[0],
          open: Number(lastRow[1]),
          high: Number(lastRow[2]),
          low: Number(lastRow[3]),
          close: Number(lastRow[4]),
        };
        const barMs = months > 1 ? 0 : spec.ms;
        let tradeAt = 0; // time of the newest trade drawn
        let frame = 0; // at most one redraw per screen frame, however many trades arrive
        const paint = () => {
          frame = 0;
          if (cancelled || replayingRef.current) return;
          candles.update({ ...bar, time: (bar.time / 1000) as UTCTimestamp });
        };
        /** One new price: move the last candle, or open a new one when its time is up. */
        const onPrice = (price: number, at: number) => {
          tradeAt = Math.max(tradeAt, at);
          if (barMs && at >= bar.time + barMs) {
            // A new candle has started: open it now, the candle stream catches up.
            const start = bucketStart(at, barMs);
            bar = { time: start, open: price, high: price, low: price, close: price };
            lastTime = start;
          } else if (at >= bar.time) {
            bar = {
              ...bar,
              high: Math.max(bar.high, price),
              low: Math.min(bar.low, price),
              close: price,
            };
          } else return;
          if (!frame && !replayingRef.current) frame = requestAnimationFrame(paint);
        };

        if (isForex(symbol)) {
          // Forex live: prices (every few seconds) arrive through the shared live
          // store (our /api/forex/prices). There's no candle stream, so the live
          // candle is built from those prices here.
          let last = 0;
          stopForex = onLiveTicks(() => {
            const tick = getLiveTick(symbol);
            if (!tick || tick.price === last || cancelled) return;
            last = tick.price;
            onPrice(tick.price, Date.now());
          });
          return;
        }

        // Smooth playback. On some connections Binance's trades arrive in
        // bursts: nothing for a few seconds, then hundreds at once, so the
        // candle sits still and then jumps. Each trade carries the time it
        // happened, so we play them out at that pace, a moment behind (just
        // as much as the bursts need, at most MAX_DELAY). The candle then
        // moves steadily, like TradingView. A smooth connection gets ~no delay.
        const MAX_DELAY = 2500;
        const queue: { p: number; T: number }[] = [];
        const lagBySecond: { sec: number; min: number; max: number }[] = [];
        let delay = 0;
        let playFrame = 0;
        const play = () => {
          playFrame = 0;
          if (cancelled) return;
          const due = Date.now() - delay;
          while (queue.length && queue[0].T <= due) {
            const t = queue.shift()!;
            onPrice(t.p, t.T);
          }
          if (queue.length) playFrame = requestAnimationFrame(play);
        };
        const onTrade = (p: number, T: number) => {
          const now = Date.now();
          const lag = now - T; // network delay plus any clock difference
          const sec = Math.floor(now / 1000);
          const last = lagBySecond.at(-1);
          if (last?.sec === sec) {
            last.min = Math.min(last.min, lag);
            last.max = Math.max(last.max, lag);
          } else lagBySecond.push({ sec, min: lag, max: lag });
          while (lagBySecond.length && lagBySecond[0].sec < sec - 20) lagBySecond.shift();
          const min = Math.min(...lagBySecond.map((l) => l.min));
          const max = Math.max(...lagBySecond.map((l) => l.max));
          delay = min + Math.min(max - min, MAX_DELAY);
          queue.push({ p, T });
          if (!playFrame) playFrame = requestAnimationFrame(play);
        };
        stopPlayback = () => cancelAnimationFrame(playFrame);

        const lower = symbol.toLowerCase();
        socket = new WebSocket(
          `${BINANCE_WS_URL}?streams=${lower}@kline_${apiInterval}${months > 1 ? "" : `/${lower}@trade`}`,
        );
        socket.onmessage = (event) => {
          const msg = JSON.parse(event.data) as { data: KlineMessage | AggTradeMessage };
          if (cancelled) return;
          if (replayingRef.current) {
            // Replay on: the chart shows the past. Keep the live candle in step
            // (in memory) but don't draw it; the chart reloads when replay ends.
            if (!("p" in msg.data)) return;
          }
          if ("p" in msg.data) {
            onTrade(Number(msg.data.p), msg.data.T);
            return;
          }
          const { k } = msg.data;
          // Trades still waiting to play are newer than what's drawn: let them
          // move the candle, so it never jumps ahead and back.
          if (queue.length && !replayingRef.current) {
            if (!merge && k.t >= lastTime) volume.update(toVolume(k.t, k.o, k.c, k.v));
            return;
          }
          if (merge) {
            // Update the newest small candle, then rebuild only the newest merged one.
            const row: KlineRow = [k.t, k.o, k.h, k.l, k.c, k.v];
            if (baseRows.at(-1)?.[0] === k.t) baseRows = [...baseRows.slice(0, -1), row];
            else if (!baseRows.length || k.t > baseRows.at(-1)![0]) baseRows = [...baseRows, row];
            // Only the last few small candles can belong to the newest merged one.
            const [t, o, h, l, c, v] = merge(baseRows.slice(-(spec.factor + 1))).at(-1)!;
            const merged = toBar(t, o, h, l, c);
            bar =
              bar.time === t
                ? {
                    time: t,
                    open: merged.open,
                    high: Math.max(merged.high, bar.high),
                    low: Math.min(merged.low, bar.low),
                    close: msg.data.E >= tradeAt ? merged.close : bar.close,
                  }
                : { ...merged, time: t };
            lastTime = Math.max(lastTime, t);
            candles.update({ ...bar, time: (bar.time / 1000) as UTCTimestamp });
            volume.update(toVolume(t, o, c, v));
            return;
          }
          if (k.t < lastTime) return;
          lastTime = k.t;
          const fromStream = toBar(k.t, k.o, k.h, k.l, k.c);
          // Keep newer trade extremes the candle message hasn't caught up with yet.
          bar =
            bar.time === k.t
              ? {
                  time: k.t,
                  open: fromStream.open,
                  high: Math.max(fromStream.high, bar.high),
                  low: Math.min(fromStream.low, bar.low),
                  close: msg.data.E >= tradeAt ? fromStream.close : bar.close,
                }
              : { ...fromStream, time: k.t };
          candles.update({ ...bar, time: (bar.time / 1000) as UTCTimestamp });
          volume.update(toVolume(k.t, k.o, k.c, k.v));
        };
      })
      .catch((error: unknown) => {
        window.clearTimeout(timeout);
        if (!cancelled && (error as Error).name !== "AbortError") {
          const message = (error as Error).message;
          setProblem(message.startsWith("Forex") ? message : null);
          setRefreshing(false);
          if (cached) setStale(true);
          else setStatus("error");
        }
      });

    return () => {
      window.clearTimeout(timeout);
      cancelled = true;
      controller.abort();
      socket?.close();
      stopForex?.();
      stopPlayback?.();
    };
  }, [symbol, interval, reloadKey, chartGen, backtestMode]);

  // ---- The new engine loads candles itself: ask for the market, then set the view ----
  useEffect(() => {
    const engine = velaRef.current;
    if (!engine) return;
    let cancelled = false;
    setProblem(null);
    setStatus("loading");
    const range = rangeRef.current;
    rangeRef.current = null;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setStatus("error");
    }, 15_000);
    void engine.load(symbol, interval).then((ok) => {
      if (cancelled) return;
      window.clearTimeout(timeout);
      if (!ok) return setStatus("error");
      const count = engine.candles.data().length;
      if (range) showRange(engine.chart, range);
      else
        engine.chart
          .timeScale()
          .setVisibleLogicalRange({ from: count - VISIBLE, to: count + RIGHT_SPACE });
      setStatus("ready");
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [symbol, interval, chartGen]);

  // ---- Your best and worst hours, shaded behind the candles ----
  const hoursKey = hours ? `${hours.best.join()}|${hours.worst.join()}` : "";
  useEffect(() => {
    const el = containerRef.current;
    const shade = hoursShadeRef.current;
    if (!el || !shade) return;
    const p = readPalette(el);
    const ms = intervalSpec(interval)?.ms ?? 0;
    shade.set(showHours && !backtest && hours ? hours : null, ms, {
      good: withAlpha(p.profit, 0.08),
      bad: withAlpha(p.loss, 0.08),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hoursKey stands for hours
  }, [hoursKey, showHours, interval, chartGen, backtest]);

  // ---- Bar replay: show the candles up to the cut, step forward on a timer ----
  useEffect(() => {
    replayingRef.current = replay !== null;
  }, [replay]);
  const shownRef = useRef(0);
  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const volume = volumeRef.current;
    if (!chart || !candles || !volume || status !== "ready" || !replay) {
      shownRef.current = 0;
      return;
    }
    const { candles: all, volume: vol } = replay.data;
    const engine = velaRef.current;
    if (engine) {
      // The new engine has its own replay: move its cursor instead of the candles.
      const n = replay.shown;
      if (replay.phase === "select") {
        if (shownRef.current) engine.replayStop();
        shownRef.current = 0;
        return;
      }
      if (shownRef.current && n === shownRef.current + 1) engine.replayStep();
      else if (n !== shownRef.current)
        void engine.replayTo((all[n - 1].time as number) * 1000).then(() => {
          if (velaRef.current === engine)
            chart
              .timeScale()
              .setVisibleLogicalRange({ from: n - VISIBLE * 0.75, to: n + VISIBLE * 0.25 });
        });
      shownRef.current = n;
      return;
    }
    if (replay.phase === "select") {
      // Picking a (new) start: show every candle again so any one can be picked.
      if (shownRef.current) {
        candles.setData([...all]);
        volume.setData([...vol]);
        shownRef.current = 0;
      }
      return;
    }
    const n = replay.shown;
    if (shownRef.current && n === shownRef.current + 1) {
      // One more candle: add just that one (the view follows it).
      const next = all[n - 1];
      candles.update(next);
      const v = vol.find((x) => x.time === next.time);
      if (v) volume.update(v);
    } else if (n !== shownRef.current) {
      const cut = all[n - 1].time;
      candles.setData(all.slice(0, n));
      volume.setData(vol.filter((x) => x.time <= cut));
      chart
        .timeScale()
        .setVisibleLogicalRange({ from: n - VISIBLE * 0.75, to: n + VISIBLE * 0.25 });
    }
    shownRef.current = n;
  }, [replay, status]);
  const replayPlaying = replay?.phase === "play" && replay.playing;
  const replaySpeed = replay?.speed ?? 1;
  useEffect(() => {
    if (!replayPlaying) return;
    const id = window.setInterval(
      () =>
        setReplay((r) =>
          !r || r.phase !== "play"
            ? r
            : r.shown >= r.data.candles.length
              ? { ...r, playing: false }
              : { ...r, shown: r.shown + 1 },
        ),
      1000 / replaySpeed,
    );
    return () => window.clearInterval(id);
  }, [replayPlaying, replaySpeed]);

  function startReplay() {
    const candles = candlesRef.current;
    const volume = volumeRef.current;
    if (!candles || !volume || status !== "ready") return;
    setPlaceModeOff();
    setReplay({
      key: replayKey,
      data: { candles: candles.data().slice(), volume: volume.data().slice() },
      phase: "select",
      shown: 0,
      playing: false,
      speed: 1,
    });
  }
  function exitReplay() {
    setReplay(null);
    setCutHover(null);
    if (velaRef.current) return velaRef.current.replayStop();
    setReloadKey((k) => k + 1); // back to the live chart, with any candles missed meanwhile
  }
  function setPlaceModeOff() {
    if (placeMode) onPlaceModeChange?.(null);
  }
  /** Click in "select bar" mode: the replay starts from the candle under x. */
  function pickReplayBar(x: number) {
    const chart = chartRef.current;
    if (!chart || !replay) return;
    const logical = chart.timeScale().coordinateToLogical(x);
    if (logical === null) return;
    const total = replay.data.candles.length;
    const shown = Math.max(2, Math.min(total, Math.round(logical) + 1));
    setCutHover(null);
    setReplay({ ...replay, phase: "play", shown, playing: false });
  }
  const replayBar = replay?.phase === "play" ? replay.data.candles[replay.shown - 1] : undefined;
  const replayAtEnd = replay?.phase === "play" && replay.shown >= replay.data.candles.length;

  // ---- Price lines: the order ticket's levels + every open position's levels ----
  // Redrawn when any line's price / title changes (compared as a string key, so a
  // new array with the same lines doesn't redraw). Lines with `onMove` can be
  // dragged up and down; the change is reported once, when the drag ends.
  const drawnRef = useRef(new Map<string, { line: IPriceLine; spec: ChartLine }>());
  const redrawRef = useRef<() => void>(() => {});
  const linesKey = JSON.stringify(
    (lines ?? []).map((l) => [l.id, l.price, l.title, l.style, l.kind, Boolean(l.onMove)]),
  );
  const linesRef = useRef(lines);
  const placeRef = useRef({ placeMode, onPlace, onPlaceModeChange });
  useEffect(() => {
    linesRef.current = lines; // latest callbacks for the drag handler
    placeRef.current = { placeMode, onPlace, onPlaceModeChange };
  });

  useEffect(() => {
    const candles = candlesRef.current;
    const el = containerRef.current;
    if (!candles || !el) return;
    const drawn = drawnRef.current;

    const draw = () => {
      drawn.forEach(({ line }) => candles.removePriceLine(line));
      drawn.clear();
      const p = readPalette(el);
      // Declutter: highest priority first; a line whose tag would land within
      // TAG_GAP px of an already-shown tag still draws, but without its tags.
      const prio = (l: ChartLine) => l.priority ?? (l.style === "position" ? 3 : 2);
      const specs = (linesRef.current ?? [])
        .filter((l) => l.price > 0)
        .sort((a, b) => prio(b) - prio(a));
      const shownY: number[] = [];
      for (const spec of specs) {
        const y = candles.priceToCoordinate(spec.price);
        const crowded = y !== null && shownY.some((sy) => Math.abs(sy - y) < TAG_GAP);
        if (y !== null && !crowded) shownY.push(y);
        const color =
          spec.kind === "sl"
            ? p.loss
            : spec.kind === "tp"
              ? TP_BLUE
              : spec.kind === "alert" || spec.style === "position"
                ? p.brand
                : p.foreground;
        const line = candles.createPriceLine({
          price: spec.price,
          title: crowded ? "" : spec.title,
          color: spec.style === "ticket" ? withAlpha(color, 0.75) : color,
          lineWidth: spec.style === "position" ? 2 : 1,
          lineStyle: spec.style === "ticket" ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: !crowded,
        });
        drawn.set(spec.id, { line, spec });
      }
    };
    draw();
    redrawRef.current = draw;
    // Zoom / scroll changes how close the tags are: re-check once per frame.
    let frame = 0;
    const onRange = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    chartRef.current?.timeScale().subscribeVisibleLogicalRangeChange(onRange);
    // Redraw in the new theme's colours when light/dark changes.
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      chartRef.current?.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
      drawn.forEach(({ line }) => candles.removePriceLine(line));
      drawn.clear();
    };
  }, [linesKey, chartGen]);

  // ---- Drag a line (SL / TP / entry) to move it ----
  useEffect(() => {
    const el = containerRef.current;
    const chart = chartRef.current;
    const candles = candlesRef.current;
    if (!el || !chart || !candles) return;

    let dragging: { id: string; price: number; pointerId: number } | null = null;

    /** The draggable line within 6px of the pointer, if any. */
    const hit = (clientY: number) => {
      const y = clientY - el.getBoundingClientRect().top;
      for (const [id, { line, spec }] of drawnRef.current) {
        if (!spec.onMove) continue;
        const ly = candles.priceToCoordinate(line.options().price);
        if (ly !== null && Math.abs(ly - y) <= 6) return id;
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      // "Place on chart" tool armed: this click sets that level at the clicked price.
      const place = placeRef.current;
      if (place.placeMode) {
        const y = e.clientY - el.getBoundingClientRect().top;
        const price = candles.coordinateToPrice(y);
        e.preventDefault();
        e.stopPropagation();
        if (price !== null && price > 0) {
          place.onPlace?.(place.placeMode, Number(price.toFixed(priceDecimals(price))));
        }
        place.onPlaceModeChange?.(null);
        return;
      }
      const id = hit(e.clientY);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      // Freeze panning / zooming while a line is being moved.
      chart.applyOptions({ handleScroll: false, handleScale: false });
      dragging = {
        id,
        price: drawnRef.current.get(id)!.line.options().price,
        pointerId: e.pointerId,
      };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) {
        el.style.cursor = placeRef.current.placeMode
          ? "crosshair"
          : hit(e.clientY)
            ? "ns-resize"
            : "";
        return;
      }
      const y = e.clientY - el.getBoundingClientRect().top;
      const price = candles.coordinateToPrice(y);
      if (price === null || price <= 0) return;
      dragging.price = Number(price.toFixed(priceDecimals(price)));
      drawnRef.current.get(dragging.id)?.line.applyOptions({ price: dragging.price });
    };
    const onUp = () => {
      if (!dragging) return;
      const { id, price, pointerId } = dragging;
      dragging = null;
      if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
      chart.applyOptions({ handleScroll: true, handleScale: true });
      // Report through the LATEST spec (fresh callbacks); the parent re-renders the lines.
      linesRef.current?.find((l) => l.id === id)?.onMove?.(price);
      // Snap back to the saved levels; if the move was accepted, the parent's
      // re-render redraws the line at its new price right after.
      redrawRef.current();
    };

    // Capture phase: we decide before the chart starts a pan.
    el.addEventListener("pointerdown", onDown, { capture: true });
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown, { capture: true });
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [chartGen]);

  // ---- Remove buttons on lines that can be removed (price alerts) ----
  // Lines move with every scroll / zoom, so their spots are re-read each frame
  // (only while such lines exist), and React only re-renders when one moves.
  const removable = (lines ?? []).filter((l) => l.onRemove && l.price > 0);
  const removableKey = removable.map((l) => `${l.id}:${l.price}`).join("|");
  const [removeSpots, setRemoveSpots] = useState<{ id: string; y: number }[]>([]);
  useEffect(() => {
    const candles = candlesRef.current;
    const chart = chartRef.current;
    const el = containerRef.current;
    const ids = removableKey ? removableKey.split("|").map((k) => k.split(":")) : [];
    let frame = 0;
    let last = "";
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!candles || !chart || !el) return;
      const spots: { id: string; y: number }[] = [];
      for (const [id, p] of ids) {
        const y = candles.priceToCoordinate(Number(p));
        if (y !== null && y > 8 && y < el.clientHeight - 30) spots.push({ id, y: Math.round(y) });
      }
      const key = JSON.stringify(spots);
      if (key !== last) {
        last = key;
        setRemoveSpots(spots);
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [removableKey, chartGen]);

  /** The chart's candles as plain bars, oldest first (for Hunt). */
  const getChartBars = useCallback((): Bar[] => {
    const out: Bar[] = [];
    for (const d of candlesRef.current?.data() ?? []) {
      if (!("open" in d)) continue;
      out.push({ t: (d.time as number) * 1000, o: d.open, h: d.high, l: d.low, c: d.close });
    }
    return out;
  }, []);

  function openMenu(e: React.MouseEvent) {
    const candles = candlesRef.current;
    const el = containerRef.current;
    if (!candles || !el || status !== "ready" || replay) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const price = candles.coordinateToPrice(e.clientY - rect.top);
    if (price === null || price <= 0) return;
    const t = chartRef.current?.timeScale().coordinateToTime(e.clientX - rect.left);
    const under = velaRef.current?.drawings.at(e.clientX - rect.left, e.clientY - rect.top);
    if (under) {
      selectedRef.current = under;
      setSelectedDrawing(under);
    }
    setMenu({
      time: typeof t === "number" ? t * 1000 : null,
      x: e.clientX,
      y: e.clientY,
      price: Number(price.toFixed(priceDecimals(price))),
      drawings: getDrawings(symbol).length,
      drawingId: selectedRef.current,
      canPaste: copiedDrawing() !== null,
    });
  }
  function menuAction(a: ChartMenuAction) {
    if (!menu) return;
    const price = menu.price;
    switch (a) {
      case "alert":
      case "entry":
      case "sl":
      case "tp":
        return onPlace?.(a, price);
      case "copy":
        return void navigator.clipboard?.writeText(String(price)).catch(() => {});
      case "reset":
        return resetView();
      case "tree":
        return setTreeOpen(true);
      case "picture":
        return void screenshot();
      case "fullscreen":
        return toggleFullscreen();
      case "remove-alerts":
        return removable.filter((l) => l.kind === "alert").forEach((l) => l.onRemove?.());
      case "remember":
      case "missed-long":
      case "missed-short": {
        if (menu.time === null) return;
        const bars = getChartBars();
        const setup = rememberMoment(
          bars,
          menu.time,
          symbol,
          interval,
          a === "remember" ? "chart" : "missed",
          a === "missed-long" ? "long" : a === "missed-short" ? "short" : undefined,
        );
        setHuntSaved(
          setup
            ? { text: `Saved to Hunt: ${setup.name}`, href: "/hunt", link: "Open Hunt" }
            : { text: "Pick a candle with some history before it." },
        );
        window.setTimeout(() => setHuntSaved(null), 3500);
        return;
      }
      case "copy-drawing": {
        const d = getDrawings(symbol).find((x) => x.id === menu.drawingId);
        if (d) copyDrawing(symbol, d);
        return;
      }
      case "draw-again": {
        const d = getDrawings(symbol).find((x) => x.id === menu.drawingId);
        if (d) {
          setSelectedDrawing(null);
          setDrawTool(toolOf(d));
        }
        return;
      }
      case "paste-drawing": {
        const clip = copiedDrawing();
        if (!clip || menu.time === null) return;
        const copy = placeCopy(clip.drawing, { time: menu.time / 1000, price: menu.price });
        saveDrawings(symbol, [...getDrawings(symbol), copy]);
        setSelectedDrawing(copy.id);
        return;
      }
      case "to-strategy":
        return void addToStrategy();
      case "remove-drawings":
        if (menu.drawings === 1) return saveDrawings(symbol, []);
        setSelectedDrawing(null);
        return void deleteDrawings();
    }
  }

  // ---- Toolbar actions ----
  const rootRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /** factor > 1 zooms out (more candles), < 1 zooms in. Anchored to the newest candle. */
  function zoom(factor: number) {
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    if (!ts || !range) return;
    const span = Math.min(HISTORY, Math.max(10, (range.to - range.from) * factor));
    ts.setVisibleLogicalRange({ from: range.to - span, to: range.to });
  }
  function resetView() {
    const ts = chartRef.current?.timeScale();
    const count = candlesRef.current?.data().length ?? 0;
    if (ts && count) ts.setVisibleLogicalRange({ from: count - VISIBLE, to: count + RIGHT_SPACE });
    chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
  }
  const takePicture = async () =>
    velaRef.current ? velaRef.current.picture() : chartRef.current?.takeScreenshot();
  async function screenshot() {
    const canvas = await takePicture();
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "jaguar-" + displayName.replace("/", "") + "-" + interval + ".png";
    link.click();
  }
  /** One tap: a picture of this chart goes into your strategy's example pictures. */
  async function addToStrategy() {
    const shot = await takePicture();
    if (!shot) return;
    const scale = Math.min(1, 1600 / shot.width);
    const small = document.createElement("canvas");
    small.width = Math.round(shot.width * scale);
    small.height = Math.round(shot.height * scale);
    small.getContext("2d")?.drawImage(shot, 0, 0, small.width, small.height);
    const res = addExample(small.toDataURL("image/jpeg", 0.82));
    setHuntSaved(
      res.ok
        ? { text: `Added to ${res.plan.name}`, href: "/plan", link: "See it" }
        : res.reason === "full"
          ? {
              text: `${res.plan!.name} already has ${MAX_EXAMPLES} pictures. Remove one first.`,
              href: "/plan",
              link: "Open strategy",
            }
          : { text: "Make a strategy first.", href: "/plan", link: "Open Strategy" },
    );
    window.setTimeout(() => setHuntSaved(null), 4000);
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen();
  }

  // ---- Trade markers (entry / exit arrows), snapped to the candle they happened in ----
  const markersKey = JSON.stringify(markers ?? []);
  useEffect(() => {
    const plugin = markersRef.current;
    const el = containerRef.current;
    if (!plugin || !el || status !== "ready") return;
    const ms = intervalSpec(interval)?.ms ?? 0;
    if (!ms) return plugin.setMarkers([]); // monthly candles: lengths vary, skip markers
    const p = readPalette(el);
    const list: SeriesMarker<Time>[] = (markers ?? [])
      .map((m) => {
        const time = (bucketStart(m.time, ms) / 1000) as Time;
        const color = m.tone === "profit" ? p.profit : m.tone === "loss" ? p.loss : p.foreground;
        if (m.kind === "event")
          return {
            id: m.id,
            time,
            position: "aboveBar",
            shape: "square",
            color: p.brand,
            text: m.text,
          };
        return m.kind === "entry"
          ? {
              id: m.id,
              time,
              position: m.side === "buy" ? "belowBar" : "aboveBar",
              shape: m.side === "buy" ? "arrowUp" : "arrowDown",
              color,
              text: m.text,
            }
          : { id: m.id, time, position: "aboveBar", shape: "circle", color, text: m.text };
      })
      .sort((a, b) => (a.time as number) - (b.time as number)) as SeriesMarker<Time>[];
    plugin.setMarkers(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markersKey stands in for `markers`
  }, [markersKey, status, interval]);

  // ---- Scroll to a trade when one is selected ----
  useEffect(() => {
    const ts = chartRef.current?.timeScale();
    if (!ts || !focusRange || status !== "ready") return;
    const ms = intervalSpec(interval)?.ms || 3_600_000;
    const pad = ms * 25; // some candles of context on each side
    try {
      ts.setVisibleRange({
        from: ((focusRange.from - pad) / 1000) as Time,
        to: ((Math.max(focusRange.to, focusRange.from) + pad) / 1000) as Time,
      });
    } catch {
      // Range outside the loaded history: leave the view as it is.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new trade is focused
  }, [focusRange?.key, status, interval]);

  const change = tick?.changePercent24h ?? 0;
  // Vela lists its indicators under our price buttons, market name and own chips.
  const velaLegendTop =
    8 + (quote && onQuickTrade && !replay ? 38 : 0) + (showLegend || indicators.length ? 24 : 0);

  return (
    <div ref={rootRef} className="bg-surface flex h-full min-h-0 flex-col overflow-x-clip">
      {/* ---- Toolbar (EdgeFlo / TradingView style) ----
           left: quick timeframes (active = solid chip) + "more" menu
           right: zoom out / in, reset, screenshot, fullscreen */}
      <div
        className={cn(
          "border-border @container flex h-10 shrink-0 items-center gap-1 border-b px-2",
          toolbarHidden && "hidden",
        )}
      >
        <TimeframePicker
          interval={interval}
          onChange={onIntervalChange}
          forex={isForex(symbol)}
          allowCustom={!backtestMode}
        />

        {onPlace && (
          <>
            <span className="bg-border mx-1.5 h-4 w-px" aria-hidden />
            {/* Place on chart: pick a level, then click the chart at the price you want */}
            <div role="group" aria-label="Place on chart" className="flex items-center gap-0.5">
              {PLACE_TOOLS.map((t) => (
                <button
                  key={t.kind}
                  type="button"
                  aria-pressed={placeMode === t.kind}
                  onClick={() => onPlaceModeChange?.(placeMode === t.kind ? null : t.kind)}
                  title={t.hint}
                  className={cn(
                    "h-7 rounded-md border px-2 text-[10.5px] font-semibold transition-colors",
                    placeMode === t.kind
                      ? t.active
                      : "border-border text-muted hover:text-foreground hover:bg-foreground/5",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {!compact && !backtestMode && (
            <>
              <ToolButton
                label={
                  replay
                    ? "Exit bar replay (back to the live chart)"
                    : "Bar replay: cut the chart at a past candle and replay what came next"
                }
                onClick={() => (replay ? exitReplay() : startReplay())}
                active={replay !== null}
              >
                <Rewind className="size-4" />
              </ToolButton>
              {/* Undo / redo always show; on a narrow chart the object tree hides
                  (it's also in the right-click menu: "Everything on this chart"). */}
              <span className="bg-border mx-1 h-4 w-px" aria-hidden />
              <ToolButton
                label="Undo (Ctrl+Z)"
                onClick={() => undoDrawings(symbol) && setSelectedDrawing(null)}
                disabled={!history.canUndo}
              >
                <Undo2 className="size-4" />
              </ToolButton>
              <ToolButton
                label="Redo (Ctrl+Y)"
                onClick={() => redoDrawings(symbol) && setSelectedDrawing(null)}
                disabled={!history.canRedo}
              >
                <Redo2 className="size-4" />
              </ToolButton>
              <span className="contents @max-[76rem]:hidden">
                <ToolButton
                  label="Object tree: everything you've drawn, to show, hide, lock or delete"
                  onClick={() => setTreeOpen((o) => !o)}
                  active={treeOpen}
                >
                  <ListTree className="size-4" />
                </ToolButton>
              </span>
              <span className="bg-border mx-1 h-4 w-px" aria-hidden />
            </>
          )}
          {toolbarExtra}
          <IndicatorsMenu
            value={indicators}
            onChange={setIndicators}
            vela={
              vela
                ? {
                    list: velaStudies,
                    onChange: setVelaStudies,
                    onSettings: (id) => velaRef.current?.openIndicator(id),
                  }
                : undefined
            }
          />
          <ChartTypeMenu type={chartType as ChartType} onChange={setChartType} />
          <CandleStyleMenu
            style={candleStyle}
            onChange={setCandleStyle}
            showVolume={showVolume}
            onShowVolumeChange={setShowVolume}
            showHours={hours ? showHours : undefined}
            onShowHoursChange={setShowHours}
          />
          <span className="contents @max-[68rem]:hidden">
            <span className="bg-border mx-1 h-4 w-px" aria-hidden />
            <ToolButton label="Save chart image" onClick={screenshot}>
              <Camera className="size-4" />
            </ToolButton>
          </span>
          <ToolButton
            label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize className="size-4" /> : <Expand className="size-4" />}
          </ToolButton>
          {onToolbarHiddenChange && (
            <ToolButton
              label="Hide this bar (timeframes move up beside the market name)"
              onClick={() => onToolbarHiddenChange(true)}
            >
              <ChevronUp className="size-4" />
            </ToolButton>
          )}
        </div>
      </div>

      {/* ---- Drawing tools column + chart canvas ---- */}
      <div className="flex min-h-0 flex-1">
        {!compact &&
          portalTo(
            toolsSlot,
            <DrawingToolbar
              vela={vela}
              tool={drawTool}
              onToolChange={setDrawTool}
              cursorStyle={cursorStyle as CursorStyle}
              onCursorStyleChange={setCursorStyle}
              magnet={magnet}
              onMagnetChange={setMagnet}
              keepDrawing={keepDrawing}
              onKeepDrawingChange={setKeepDrawing}
              locked={drawLocked}
              onLockedChange={setDrawLocked}
              hidden={drawHidden}
              onHiddenChange={setDrawHidden}
              hasSelection={selectedDrawing !== null}
              onDelete={deleteDrawings}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              favoritesShown={favShown}
              onFavoritesShownChange={setFavShown}
            />,
          )}
        <div
          className="group/chart relative min-h-0 flex-1"
          style={{ cursor: CURSOR_CSS[cursorStyle] ?? "crosshair" }}
          onContextMenu={openMenu}
        >
          <div
            ref={containerRef}
            className="absolute inset-0"
            style={{ "--legend-top": `${velaLegendTop}px` } as CSSProperties}
          />
          {/* Zoom sits on the chart and only shows while the mouse is over it, so
              the bar above stays short. */}
          {status === "ready" && (
            <div className="border-border bg-surface absolute bottom-10 left-1/2 z-[6] flex -translate-x-1/2 items-center gap-0.5 rounded-md border p-0.5 opacity-0 transition-opacity duration-150 group-hover/chart:opacity-100 focus-within:opacity-100">
              <ToolButton label="Zoom out" onClick={() => zoom(1.5)}>
                <ZoomOut className="size-4" />
              </ToolButton>
              <ToolButton label="Zoom in" onClick={() => zoom(1 / 1.5)}>
                <ZoomIn className="size-4" />
              </ToolButton>
              <ToolButton label="Reset view" onClick={resetView}>
                <Maximize2 className="size-3.5" />
              </ToolButton>
            </div>
          )}
          {/* A small x at the left end of each price alert line removes it. */}
          {status === "ready" &&
            removeSpots.map((s) => (
              <button
                key={s.id}
                type="button"
                onPointerDownCapture={(e) => e.stopPropagation()}
                onClick={() => removable.find((l) => l.id === s.id)?.onRemove?.()}
                aria-label="Remove this alert"
                title="Remove this alert"
                style={{ top: s.y - 9, left: 8 }}
                className="border-brand bg-surface text-brand-ink hover:bg-brand hover:text-brand-foreground absolute z-[7] grid size-[18px] place-items-center rounded-full border transition-colors"
              >
                <X className="size-3" />
              </button>
            ))}
          {status === "ready" && !backtestMode && !replay && (
            <HuntEye
              symbol={symbol}
              interval={interval}
              aside={vela}
              getBars={getChartBars}
              onAddToStrategy={addToStrategy}
            />
          )}
          {huntSaved && (
            <div
              role="status"
              className="bg-foreground text-background animate-fade-up absolute top-3 left-1/2 z-[8] flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-medium"
            >
              <Eye className="size-3.5" />
              {huntSaved.text}
              {huntSaved.href && (
                <a href={huntSaved.href} className="underline underline-offset-2">
                  {huntSaved.link}
                </a>
              )}
            </div>
          )}
          {menu && (
            <ChartContextMenu
              x={menu.x}
              y={menu.y}
              price={formatQuote(menu.price)}
              name={displayName}
              above={tick?.price ? menu.price > tick.price : null}
              canPlace={!!onPlace && !backtestMode}
              canRemember={menu.time !== null}
              alertCount={removable.filter((l) => l.kind === "alert").length}
              drawingCount={menu.drawings}
              drawingName={
                menu.drawingId
                  ? (toolOfDrawing(savedDrawings.find((d) => d.id === menu.drawingId))?.label ??
                    "Drawing")
                  : undefined
              }
              canPaste={menu.canPaste && menu.time !== null}
              fullscreen={fullscreen}
              onAction={menuAction}
              onClose={() => setMenu(null)}
            />
          )}
          {/* Top bar hidden: a small pull-tab on the chart's top edge brings it back. */}
          {toolbarHidden && onToolbarHiddenChange && (
            <button
              type="button"
              onClick={() => onToolbarHiddenChange(false)}
              aria-label="Show chart toolbar"
              className="group/tab bg-foreground/[0.06] hover:bg-brand hover:text-brand-foreground text-muted absolute top-0 left-1/2 z-20 flex h-3.5 -translate-x-1/2 items-center gap-1 overflow-hidden rounded-b-lg px-3 text-[10.5px] font-medium transition-all hover:h-6 hover:px-3.5"
            >
              <ChevronDown className="size-3 shrink-0" />
              <span className="hidden whitespace-nowrap group-hover/tab:inline">Show toolbar</span>
            </button>
          )}
          <FavoritesBar
            vela={vela}
            favorites={compact || !favShown ? [] : favorites}
            tool={drawTool}
            cursorStyle={cursorStyle as CursorStyle}
            onPick={(t) => {
              if (t.action === "delete") return deleteDrawings();
              if (t.cursorStyle) setCursorStyle(t.cursorStyle);
              setDrawTool(t.tool);
            }}
            position={favPos}
            onMove={(p) => setFavPosRaw(JSON.stringify(p))}
            onClose={() => setFavShown(false)}
          />
          <DrawingLayer
            getApis={getApis}
            ready={status === "ready"}
            symbol={symbol}
            tool={ownTool}
            onToolChange={setDrawTool}
            magnet={magnet}
            locked={drawLocked}
            hidden={drawHidden}
            interval={interval}
            selectedId={selectedDrawing}
            onSelect={(id) => {
              selectedRef.current = id;
              setSelectedDrawing(id);
            }}
            onUseLevels={onUseLevels}
            riskAmount={riskAmount}
            keepTool={keepDrawing}
            velaDraws={vela}
          />

          {/* Bar replay, "select bar": a scissors line follows the mouse and the
              candles after it are blurred, like TradingView. Click to cut there. */}
          {replay?.phase === "select" && (
            <div
              className="absolute inset-0 z-20"
              style={{ cursor: "none" }}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const axis = chartRef.current?.priceScale("right").width() ?? 0;
                const x = Math.min(e.clientX - r.left, r.width - axis);
                setCutHover({ x, y: e.clientY - r.top, axis });
              }}
              onPointerLeave={() => setCutHover(null)}
              onClick={(e) =>
                pickReplayBar(e.clientX - e.currentTarget.getBoundingClientRect().left)
              }
            >
              {cutHover && (
                <>
                  <div
                    className="bg-surface/60 pointer-events-none absolute inset-y-0 backdrop-blur-[3px]"
                    style={{ left: cutHover.x, right: cutHover.axis }}
                  />
                  <div
                    className="bg-brand pointer-events-none absolute inset-y-0 w-px"
                    style={{ left: cutHover.x }}
                  />
                  <Scissors
                    className="text-brand pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rotate-90"
                    style={{ left: cutHover.x, top: cutHover.y }}
                    aria-hidden
                  />
                </>
              )}
              <div className="bg-foreground text-background pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[11px] font-medium shadow-lg">
                Click the candle to replay from: everything after it is hidden
              </div>
            </div>
          )}

          {placeMode && (
            <div className="bg-foreground text-background pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-full px-3 py-1 text-[10.5px] font-medium shadow-lg">
              Click the chart to set your{" "}
              {placeMode === "entry" ? "entry" : placeMode === "sl" ? "stop loss" : "take profit"} ·
              Esc to cancel
            </div>
          )}

          {/* SELL / BUY, under the legend (like TradingView): live prices and the spread */}
          {quote && onQuickTrade && !replay && (
            <div
              className={cn(
                "absolute left-3 z-10 flex items-center gap-1.5",
                showLegend ? "top-8" : "top-2",
              )}
            >
              <button
                type="button"
                onClick={() => onQuickTrade("sell")}
                title="Sell at market (opens the order panel)"
                className="bg-loss flex h-8 min-w-20 flex-col items-center justify-center rounded px-2 leading-tight text-white transition-opacity hover:opacity-90"
              >
                <span className="tabular text-[11px] font-semibold">{formatQuote(quote.bid)}</span>
                <span className="text-[9px] font-semibold tracking-wide">SELL</span>
              </button>
              <span className="text-muted tabular min-w-8 text-center text-[10.5px]" title="Spread">
                {formatQuote(quote.ask - quote.bid)}
              </span>
              <button
                type="button"
                onClick={() => onQuickTrade("buy")}
                title="Buy at market (opens the order panel)"
                className="bg-profit flex h-8 min-w-20 flex-col items-center justify-center rounded px-2 leading-tight text-white transition-opacity hover:opacity-90"
              >
                <span className="tabular text-[11px] font-semibold">{formatQuote(quote.ask)}</span>
                <span className="text-[9px] font-semibold tracking-wide">BUY</span>
              </button>
            </div>
          )}

          {/* Legend, top-left over the chart: "BTC/USD · 5m ●  59,712.40 −2.31%" */}
          {showLegend && (
            <div className="pointer-events-none absolute top-2 left-3 z-10 flex items-center gap-2 text-[12px]">
              <span className="font-semibold">{displayName}</span>
              <span className="text-muted">· {intervalSpec(interval)?.label ?? interval}</span>
              {backtestMode ? (
                (() => {
                  // Replay: the last revealed candle, never today's live price.
                  const bar = backtest.bars[backtest.shown - 1];
                  return (
                    <>
                      <span className="text-muted">· Replay</span>
                      {bar && <span className="tabular font-medium">{formatQuote(bar.close)}</span>}
                    </>
                  );
                })()
              ) : (
                <span className="bg-profit size-1.5 rounded-full" title="Live" />
              )}
              {tick && !backtestMode && (
                <>
                  <span className="tabular font-medium">{formatQuote(tick.price)}</span>
                  <span className={cn("tabular", change >= 0 ? "text-profit" : "text-loss")}>
                    {formatPercent(change)}
                  </span>
                </>
              )}
              <StudyChips value={indicators} onChange={setIndicators} />
            </div>
          )}

          {treeOpen && !compact && (
            <ObjectTree
              symbol={symbol}
              marketName={displayName}
              selectedId={selectedDrawing}
              onSelect={setSelectedDrawing}
              onClose={() => setTreeOpen(false)}
              interval={interval}
            />
          )}

          {/* Indicator chips on their own when the market legend is off */}
          {!showLegend && (
            <div
              className="pointer-events-none absolute left-3 z-10 flex flex-wrap items-center gap-1.5"
              style={{ top: quote && onQuickTrade && !replay ? 46 : 8 }}
            >
              <StudyChips value={indicators} onChange={setIndicators} />
            </div>
          )}

          {forexClosed && (
            <div className="border-border bg-surface/95 text-muted absolute top-9 left-2 z-[5] max-w-xs rounded-lg border px-3 py-2 text-[11.5px] leading-snug shadow-sm">
              <b className="text-foreground">The forex market is closed for the weekend.</b> Prices
              stand still until it opens again on Sunday at 22:00 UTC.
            </div>
          )}

          {/* Saved candles on screen: say so quietly while fresh ones arrive. */}
          {status === "ready" && !backtestMode && (refreshing || stale) && (
            <div
              role="status"
              className="border-border bg-surface/95 text-muted absolute bottom-9 left-1/2 z-[6] flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px]"
            >
              {stale ? (
                <>
                  <WifiOff className="size-3.5" />
                  Showing saved candles, they may be out of date.
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="text-foreground font-semibold underline underline-offset-2"
                  >
                    Try again
                  </button>
                </>
              ) : (
                <>
                  <span className="bg-brand size-1.5 animate-pulse rounded-full" />
                  Catching up to the latest prices
                </>
              )}
            </div>
          )}

          {/* Covers the chart until the candles are in (no half-drawn chart). */}
          {status !== "ready" && (
            <div
              role="status"
              aria-live="polite"
              className="bg-surface text-muted absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 text-[12px]"
            >
              {status === "loading" ? (
                <ChartLoader name={displayName} />
              ) : (
                <>
                  <span className="max-w-sm">
                    {problem ?? "Couldn't load the chart. Check your connection."}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="bg-brand text-brand-foreground h-8 rounded-md px-4 font-semibold"
                  >
                    Try again
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {/* ---- Bar replay controls (like TradingView's) ---- */}
      {replay && (
        <div
          role="toolbar"
          aria-label="Bar replay"
          className="border-border relative flex h-11 shrink-0 items-center justify-center gap-1 border-t px-2"
        >
          <button
            type="button"
            onClick={() => setReplay({ ...replay, phase: "select", playing: false })}
            aria-pressed={replay.phase === "select"}
            title="Pick a different candle to start the replay from"
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
              replay.phase === "select"
                ? "bg-foreground/10 text-foreground"
                : "text-muted hover:text-foreground hover:bg-foreground/5",
            )}
          >
            <Scissors className="size-4" />
            Select bar
          </button>
          <span className="bg-border mx-1.5 h-5 w-px" aria-hidden />
          <ToolButton
            label={replay.playing ? "Pause" : "Play: reveal the next candles one by one"}
            onClick={() => setReplay((r) => r && { ...r, playing: !r.playing })}
            disabled={replay.phase !== "play" || replayAtEnd}
          >
            {replay.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </ToolButton>
          <ToolButton
            label="Forward one candle"
            onClick={() =>
              setReplay(
                (r) =>
                  r && {
                    ...r,
                    shown: Math.min(r.shown + 1, r.data.candles.length),
                    playing: false,
                  },
              )
            }
            disabled={replay.phase !== "play" || replayAtEnd}
          >
            <StepForward className="size-4" />
          </ToolButton>
          <button
            type="button"
            onClick={() =>
              setReplay(
                (r) =>
                  r && {
                    ...r,
                    speed:
                      REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(r.speed) + 1) % REPLAY_SPEEDS.length],
                  },
              )
            }
            title="Replay speed: candles per second (click to change)"
            className="text-muted hover:text-foreground hover:bg-foreground/5 tabular h-8 min-w-10 rounded-md px-2 text-[12px] font-semibold"
          >
            {replay.speed}x
          </button>
          <span className="bg-border mx-1.5 h-5 w-px" aria-hidden />
          <span className="text-muted tabular min-w-40 text-center text-[11.5px]">
            {replay.phase === "select"
              ? "Click a candle on the chart"
              : replayAtEnd
                ? "Caught up: this is the latest candle"
                : replayBar
                  ? new Date((replayBar.time as number) * 1000).toLocaleString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "UTC",
                    }) + " UTC"
                  : ""}
          </span>
          <ToolButton label="Jump to now (end the replay)" onClick={exitReplay}>
            <SkipForward className="size-4" />
          </ToolButton>
          <button
            type="button"
            onClick={exitReplay}
            aria-label="Close bar replay"
            title="Close bar replay (back to the live chart)"
            className="text-muted hover:text-foreground hover:bg-foreground/5 absolute right-2 grid size-8 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {/* ---- Footer: candle countdown + live UTC clock (like TradingView) ---- */}
      {!backtestMode && (
        <ChartClock
          interval={interval}
          ranges={
            <div role="group" aria-label="Date range" className="flex items-center gap-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={r.title}
                  onClick={() => pickRange(r.id)}
                  aria-pressed={activeRange === r.id}
                  className={cn(
                    "h-5 rounded px-1.5 font-medium transition-colors",
                    activeRange === r.id && r.interval === interval
                      ? "bg-foreground/10 text-foreground"
                      : "hover:text-foreground hover:bg-foreground/5",
                  )}
                >
                  {r.id}
                </button>
              ))}
            </div>
          }
        />
      )}
    </div>
  );
}

/** A past candle for backtesting (time in UNIX seconds). */
export type BacktestBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

/** An arrow / dot on the candle where something happened (time in ms). */
export type ChartMarker = {
  id: string;
  time: number;
  /** "event": a scheduled news event (rate decision, jobs report), drawn as a small square. */
  kind: "entry" | "exit" | "event";
  side: "buy" | "sell";
  tone: "profit" | "loss" | "neutral";
  text: string;
};

/** Levels you can drop onto the chart with a click. */
/** Take-profit lines are blue (TradingView style), so they never blend in with green candles. */
const TP_BLUE = "#2962ff";

export type PlaceKind = "entry" | "sl" | "tp" | "alert";

const PLACE_TOOLS: { kind: PlaceKind; label: string; hint: string; active: string }[] = [
  {
    kind: "entry",
    label: "Entry",
    hint: "Click the chart where you want to enter (makes it a limit or stop order)",
    active: "border-foreground bg-foreground text-background",
  },
  {
    kind: "sl",
    label: "SL",
    hint: "Click the chart where your stop loss should be",
    active: "border-loss bg-loss text-white",
  },
  {
    kind: "tp",
    label: "TP",
    hint: "Click the chart where your take profit should be",
    active: "border-[#2962ff] bg-[#2962ff] text-white",
  },
  {
    kind: "alert",
    label: "Alert",
    hint: "Click the chart at a price: you get a sound and a pop-up when the price gets there",
    active: "border-brand bg-brand text-white",
  },
];

/** Mouse cursor over the chart for each cursor style (Dot = small filled circle). */
const CURSOR_CSS: Record<string, string> = {
  cross: "crosshair",
  dot: `url("data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="3" fill="#131722" stroke="#fff" stroke-width="1"/></svg>',
  )}") 6 6, auto`,
  arrow: "default",
};

type Replay = {
  /** symbol|interval the replay belongs to. */
  key: string;
  /** Every candle (and volume bar) as it was when the replay started. */
  data: {
    candles: ReturnType<ISeriesApi<"Candlestick">["data"]>[number][];
    volume: ReturnType<ISeriesApi<"Histogram">["data"]>[number][];
  };
  /** "select": picking the candle to cut at. "play": showing candles 1..shown. */
  phase: "select" | "play";
  shown: number;
  playing: boolean;
  /** Candles per second. */
  speed: number;
};
const REPLAY_SPEEDS = [1, 3, 10, 0.5];

/**
 * Your favourite timeframes, pinned as chips on the chart bar. Star any
 * timeframe in the menu to pin it (like TradingView); saved on this device.
 */
const DEFAULT_FAVORITES = "5m,15m,1h,4h,1d";
/** Order on the bar: seconds, then minutes... (custom ones by their length). */
const byLength = (a: string, b: string) =>
  (intervalSpec(a)?.ms || 4e10 * (intervalSpec(a)?.factor ?? 1)) -
  (intervalSpec(b)?.ms || 4e10 * (intervalSpec(b)?.factor ?? 1));
function useFavoriteIntervals(): [TradeInterval[], (v: TradeInterval) => void] {
  const [raw, setRaw] = useLocalPref<string>("jaguar-timeframe-favorites", DEFAULT_FAVORITES);
  // Unknown values dropped, shortest first (1m before 5m before 1h ...).
  const favorites = [...new Set(raw.split(","))].filter((v) => intervalSpec(v)).sort(byLength);
  const toggle = (v: TradeInterval) =>
    setRaw(
      (favorites.includes(v) ? favorites.filter((f) => f !== v) : [...favorites, v]).join(","),
    );
  return [favorites, toggle];
}
const intervalLabel = (v: TradeInterval) => intervalSpec(v)?.label ?? v;

function IntervalChip({
  value,
  active,
  onClick,
}: {
  value: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-7 min-w-8 shrink-0 rounded-md px-1.5 text-[12px] font-medium whitespace-nowrap transition-colors",
        active
          ? "bg-brand text-brand-foreground font-semibold"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {intervalLabel(value)}
    </button>
  );
}

/** Your own timeframes (7m, 45m, 2D...), saved on this device. */
function useCustomIntervals(): [string[], (v: string) => void, (v: string) => void] {
  const [raw, setRaw] = useLocalPref<string>("jaguar-custom-intervals", "");
  const list = [...new Set(raw.split(","))].filter((v) => intervalSpec(v)?.custom).sort(byLength);
  return [
    list,
    (v) => setRaw([...list.filter((x) => x !== v), v].join(",")),
    (v) => setRaw(list.filter((x) => x !== v).join(",")),
  ];
}

/** Quick timeframe chips + the "more timeframes" menu (chart bar, or the page header). */
export function TimeframePicker({
  interval,
  onChange,
  forex = false,
  allowCustom = true,
}: {
  interval: TradeInterval;
  onChange: (v: TradeInterval) => void;
  /** Forex has no seconds charts. */
  forex?: boolean;
  /** Backtests load their own candles: only the standard timeframes there. */
  allowCustom?: boolean;
}) {
  const [allFavorites, toggleFavorite] = useFavoriteIntervals();
  const usable = (v: string) => {
    const sp = intervalSpec(v);
    return !!sp && !(forex && sp.cryptoOnly) && (allowCustom || !sp.custom);
  };
  const favorites = allFavorites.filter(usable);
  return (
    <div role="group" aria-label="Chart timeframe" className="flex min-w-0 items-center gap-0.5">
      <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
        {favorites.map((value) => (
          <IntervalChip
            key={value}
            value={value}
            active={value === interval}
            onClick={() => onChange(value)}
          />
        ))}
      </div>
      {/* The current timeframe when it isn't pinned (7m, 1s...): always visible. */}
      {!favorites.includes(interval) && (
        <IntervalChip value={interval} active onClick={() => onChange(interval)} />
      )}
      <IntervalMenu
        interval={interval}
        onChange={onChange}
        favorites={favorites}
        onToggleFavorite={toggleFavorite}
        forex={forex}
        allowCustom={allowCustom}
      />
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  children,
  disabled = false,
  active = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active || undefined}
      title={label}
      className={cn(
        "grid size-7 place-items-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-35",
        active
          ? "bg-foreground text-background"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {children}
    </button>
  );
}

/** The chevron after the quick timeframes: every timeframe, in a small menu. */
function IntervalMenu({
  interval,
  onChange,
  favorites,
  onToggleFavorite,
  forex,
  allowCustom,
}: {
  interval: TradeInterval;
  onChange: (v: TradeInterval) => void;
  favorites: TradeInterval[];
  onToggleFavorite: (v: TradeInterval) => void;
  forex: boolean;
  allowCustom: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [customs, addCustom, removeCustom] = useCustomIntervals();
  const [num, setNum] = useState("");
  const [unit, setUnit] = useState<"s" | "m" | "h" | "d" | "w">("m");
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  function addTyped() {
    const v = normalizeInterval(`${Number(num)}${unit}`);
    const sp = v ? intervalSpec(v) : null;
    if (!v || !sp) return setNote("That isn't a timeframe we can build. Try 7 minutes or 2 days.");
    if (forex && sp.cryptoOnly) return setNote("Forex charts start at 1 minute.");
    if (!sp.custom) {
      // Already a standard one (e.g. 60 minutes = 1h): just switch to it.
      onChange(sp.value);
      setOpen(false);
      return;
    }
    addCustom(sp.value);
    onChange(sp.value);
    setNum("");
    setNote(null);
    setOpen(false);
  }

  const groups: { title: string; items: { value: string; name: string; custom?: boolean }[] }[] = [
    ...(["Seconds", "Minutes", "Hours", "Days", "Months"] as const)
      .filter((g) => !(forex && g === "Seconds"))
      .map((g) => ({
        title: g,
        items: TRADE_INTERVALS.filter((i) => i.group === g).map((i) => ({
          value: i.value as string,
          name: i.name as string,
        })),
      })),
    ...(allowCustom
      ? [
          {
            title: "Your timeframes",
            items: customs
              .filter((v) => !(forex && intervalSpec(v)?.cryptoOnly))
              .map((v) => ({ value: v, name: intervalSpec(v)!.name, custom: true })),
          },
        ]
      : []),
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More timeframes"
        aria-expanded={open}
        title="More timeframes"
        className="text-muted hover:text-foreground hover:bg-foreground/5 grid h-7 w-6 place-items-center rounded-md"
      >
        <ChevronDown className="size-3.5" />
      </button>
      {open && (
        <div className="border-border bg-surface no-scrollbar absolute top-full left-0 z-40 mt-1 max-h-[70vh] w-64 overflow-y-auto rounded-lg border p-1 shadow-lg">
          <p className="text-muted px-2.5 pt-1.5 pb-1 text-[10.5px] leading-snug">
            Tap <Star className="inline size-3 align-[-2px]" /> to pin a timeframe to the bar.
          </p>
          {allowCustom && (
            <form
              className="border-border mx-1 mt-1 mb-1 rounded-md border p-2"
              onSubmit={(e) => {
                e.preventDefault();
                addTyped();
              }}
            >
              <p className="text-[11.5px] font-semibold">Make your own</p>
              <p className="text-muted text-[10.5px] leading-snug text-pretty">
                Any length: 7 minutes, 45 minutes, 2 days.
              </p>
              <div className="mt-1.5 flex gap-1">
                <input
                  value={num}
                  onChange={(e) => {
                    setNum(e.target.value.replace(/[^0-9]/g, "").slice(0, 4));
                    setNote(null);
                  }}
                  inputMode="numeric"
                  placeholder="7"
                  aria-label="Timeframe length"
                  className="border-border bg-surface focus:border-brand tabular h-7 w-12 rounded-md border px-1.5 text-[12px] outline-none"
                />
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as typeof unit)}
                  aria-label="Timeframe unit"
                  className="border-border bg-surface h-7 min-w-0 flex-1 rounded-md border px-1 text-[12px]"
                >
                  {!forex && <option value="s">seconds</option>}
                  <option value="m">minutes</option>
                  <option value="h">hours</option>
                  <option value="d">days</option>
                  <option value="w">weeks</option>
                </select>
                <button
                  type="submit"
                  disabled={!Number(num)}
                  className="bg-brand text-brand-foreground h-7 rounded-md px-2 text-[11.5px] font-semibold disabled:opacity-40"
                >
                  Add
                </button>
              </div>
              {note && <p className="text-loss mt-1 text-[10.5px] leading-snug">{note}</p>}
            </form>
          )}
          {groups.map(({ title, items }) =>
            items.length ? (
              <div key={title} className="py-1">
                <p className="text-muted px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] uppercase">
                  {title}
                </p>
                <ul>
                  {items.map((i) => {
                    const fav = favorites.includes(i.value);
                    return (
                      <li key={i.value} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            onChange(i.value);
                            setOpen(false);
                          }}
                          className={cn(
                            "flex h-8 w-full items-center rounded-md px-2.5 text-[12px]",
                            i.value === interval
                              ? "bg-foreground text-background font-medium"
                              : "hover:bg-foreground/5",
                          )}
                        >
                          {i.name}
                        </button>
                        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
                          {i.custom && (
                            <button
                              type="button"
                              onClick={() => removeCustom(i.value)}
                              aria-label={`Remove ${i.name}`}
                              title="Remove this timeframe"
                              className={cn(
                                "grid size-6 place-items-center rounded",
                                i.value === interval
                                  ? "hover:bg-background/15"
                                  : "text-muted/70 hover:bg-foreground/10",
                              )}
                            >
                              <X className="size-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(i.value)}
                            aria-pressed={fav}
                            aria-label={fav ? `Unpin ${i.name}` : `Pin ${i.name} to the bar`}
                            title={fav ? "Unpin from the bar" : "Pin to the bar"}
                            className={cn(
                              "grid size-6 place-items-center rounded",
                              i.value === interval
                                ? "hover:bg-background/15"
                                : "hover:bg-foreground/10",
                              fav ? "text-brand" : "text-muted/60",
                            )}
                          >
                            <Star className={cn("size-3.5", fav && "fill-current")} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Bottom bar of the chart: time until the current candle closes, and a live
 * UTC clock. The chart's time axis is in UTC too (Binance's candles are UTC),
 * matching TradingView's default.
 */
/**
 * Date-range buttons under the chart (like TradingView): show the last day,
 * 5 days, month ... on a timeframe that fits that span, e.g. 1M = 1-hour candles.
 */
type RangeId = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "5Y" | "All";
const DAY = 86_400;
const RANGES: { id: RangeId; interval: TradeInterval; title: string; seconds?: number }[] = [
  { id: "1D", interval: "5m", seconds: DAY, title: "Last 1 day (5-minute candles)" },
  { id: "5D", interval: "15m", seconds: 5 * DAY, title: "Last 5 days (15-minute candles)" },
  { id: "1M", interval: "2h", seconds: 30 * DAY, title: "Last month (2-hour candles)" },
  { id: "3M", interval: "6h", seconds: 91 * DAY, title: "Last 3 months (6-hour candles)" },
  { id: "6M", interval: "12h", seconds: 182 * DAY, title: "Last 6 months (12-hour candles)" },
  { id: "YTD", interval: "1d", title: "Year to date: since 1 January (daily candles)" },
  { id: "1Y", interval: "1d", seconds: 365 * DAY, title: "Last year (daily candles)" },
  { id: "5Y", interval: "1w", seconds: 5 * 365 * DAY, title: "Last 5 years (weekly candles)" },
  { id: "All", interval: "1M", title: "All available history (monthly candles)" },
];

function showRange(chart: IChartApi, id: RangeId) {
  const r = RANGES.find((x) => x.id === id)!;
  const ts = chart.timeScale();
  if (id === "All") return ts.fitContent();
  const to = Math.floor(Date.now() / 1000);
  const from =
    id === "YTD" ? Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000 : to - (r.seconds ?? DAY);
  try {
    ts.setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
  } catch {
    ts.fitContent(); // not enough history for that span: show all we have
  }
}

function ChartClock({ interval, ranges }: { interval: TradeInterval; ranges?: React.ReactNode }) {
  const [now, setNow] = useState<number | null>(null); // null on the server: no clock mismatch
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const ms = intervalSpec(interval)?.ms ?? 0;
  const pad = (n: number) => String(n).padStart(2, "0");
  let countdown: string | null = null;
  if (now !== null && ms > 0) {
    // Candles start at multiples of their length (custom ones from midnight UTC); weeks start Monday.
    const offset = interval === "1w" ? 4 * 86_400_000 : 0;
    const left = Math.ceil((bucketStart(now - offset, ms) + ms - (now - offset)) / 1000);
    const d = Math.floor(left / 86_400);
    const h = Math.floor((left % 86_400) / 3600);
    const m = Math.floor((left % 3600) / 60);
    countdown =
      d > 0
        ? `${d}d ${pad(h)}:${pad(m)}`
        : h > 0
          ? `${h}:${pad(m)}:${pad(left % 60)}`
          : `${pad(m)}:${pad(left % 60)}`;
  }

  return (
    <div className="border-border text-muted tabular flex h-7 shrink-0 items-center justify-end gap-4 border-t px-3 text-[10.5px]">
      <div className="mr-auto">{ranges}</div>
      {countdown && (
        <span title="Time until the current candle closes">
          Candle closes in <span className="text-foreground font-medium">{countdown}</span>
        </span>
      )}
      <span title="Chart times are in UTC">
        {now !== null ? new Date(now).toISOString().slice(11, 19) : "--:--:--"} UTC
      </span>
    </div>
  );
}

/** Render `node` into `slot` when given (multi-chart tools column), else in place. */
function portalTo(slot: HTMLElement | null | undefined, node: React.ReactNode) {
  return slot ? createPortal(node, slot) : node;
}
