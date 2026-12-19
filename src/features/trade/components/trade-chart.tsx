"use client";
/**
 * The Trade page's main chart, also used by backtests.
 *
 *   ┌ BTC/USD  64,123.45  +1.25%                 1m 5m 15m 1H 4H 1D ┐
 *   │ candles + volume, crosshair, price scale, scroll + zoom         │
 *   └──────────────────────────────────────────────────────────────────┘
 *
 * Vela (@luxalgo/vela) draws it, through the small set of calls in chart-api.ts
 * (see vela-engine.ts): it loads the candles from Jaguar's own price sources,
 * keeps them live and follows the light and dark theme. This file is what
 * surrounds it: toolbar, order lines, markers, drawing tools, bar replay, menus.
 * For a backtest the page hands over the candles instead.
 *
 * Vela's licence asks for its visible mark on every screen with a chart: keep
 * the small logo it draws in the corner.
 */
import { freshPrey, lastTimeLabel } from "@/features/hunt/hunt";
import { useHunt } from "@/features/hunt/hunt-store";
import type { VelaEngine } from "@/features/charting/vela-engine";
import {
  hiddenStudies,
  keepSavedVisibility,
  readVelaStudies,
  VELA_INDICATORS_KEY,
  type VelaStudy,
} from "@/features/charting/vela-indicators";
import { paintTradeZones, type TradeZones } from "@/features/charting/trade-zones";
import type {
  Candle,
  CandleSeries,
  ChartApi,
  LogicalRange,
  Marker,
  PriceLine,
  VolumeSeries,
} from "@/features/charting/chart-api";
import { onBackground, readPalette, TP_BLUE, withAlpha } from "@/features/charting/chart-palette";
import {
  BackToPlace,
  CrosshairPlus,
  DemoClicks,
  LongPressValues,
  HistoryStart,
  readWatermark,
  useWatermark,
  watermarkKey,
  WatermarkMenu,
} from "./chart-extras";
import { nextBars, type Revealed } from "@/features/charting/given-bars";
import { PinLayer, type PinBoard } from "./pin-layer";
import { HoursShade, type HourBands } from "./hours-shade";
import { SessionBands } from "./session-bands";
import {
  Camera,
  Presentation,
  Keyboard,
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
  Eye,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  backgroundColor,
  CandleStyleMenu,
  CHART_BACKGROUND_PREF,
  volumeBase,
} from "./candle-style";
import { ChartTypeMenu, IndicatorsMenu, StudyChips } from "./chart-studies-menus";
import { useChartStudies } from "./use-chart-studies";
import { ChartLoader } from "./chart-loader";
import { ChartContextMenu, type ChartMenuAction } from "./chart-context-menu";
import type { Bar } from "@/features/hunt/hunt";
import { rememberMoment } from "@/features/hunt/hunt-store";
import { addExample } from "@/features/plan/plan-store";
import { HuntEye } from "@/features/hunt/components/hunt-eye";
import { parseStored } from "@/lib/stored";
import { ChartGuard } from "@/features/charting/chart-guard";
import {
  mergeDocs,
  toDocs,
  toolOf,
  velaToolFor,
  type ChartTool,
} from "@/features/charting/vela-drawings";
import { ObjectTree } from "./object-tree";
import { BOARD_RETURN_PREF, toggleBoard, type ChartType } from "../chart-studies";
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
  newDrawingId,
  type Drawing,
  intervalsFor,
  NEW_DRAWING_TIMEFRAMES_PREF,
  TIMEFRAME_CHOICES,
  type TimeframeChoice,
} from "../drawings-store";
import { useLocalPref } from "../use-local-pref";
import { confirmAction } from "./confirm-dialog";
import { DrawingLayer, type BoxLevels, type DrawTool } from "./drawing-layer";
import { BOARD_SHORTCUT, type ChartCommand } from "../chart-shortcuts";
import { notify } from "../paper-engine";
import { learnShortcut } from "../shortcut-tips-store";
import { panFarRange, panRange, rangeForDate, zoomRange } from "../chart-view";
import { PRICE_SCALE_PREF, readPriceScale, toggleScale, type PriceScale } from "../price-scale";
import { useChartKeys } from "./use-chart-keys";
import { GoToDate, IntervalBox, ShortcutsHelp } from "./shortcut-windows";
import { BoardToPlanMenu } from "./board-to-plan";
import { withDrawings } from "./chart-picture";
import { DrawingToolbar, toolOfDrawing, FavoritesBar, type CursorStyle } from "./drawing-toolbar";
import { formatPercent, formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLiveTick } from "@/features/market/live-store";
import { useNow } from "@/features/plan/use-now";
import {
  forexOpen,
  isForex,
  marketInfo,
  TRADE_INTERVALS,
  bucketStart,
  intervalSpec,
  normalizeInterval,
  type TradeInterval,
} from "@/features/market/symbols";
import { orderForLevel } from "@/features/market/order-book";
import { saveFile } from "@/lib/export/download";
import { toCsv } from "@/lib/export/csv";
import { candlesFileName, candlesTable } from "../candles-export";

/** Most candles on screen after zooming out with the button. */
const MOST_VISIBLE = 500;
/**
 * Changing timeframe keeps the same stretch of time on screen, so a drawing made
 * on 1h is the same size on 5m (no zooming in and out). At most this many
 * candles (about one pixel each on a laptop: Vela draws them as close as half
 * a pixel), so 1h to 5m (12 times the candles) still fits a typical view.
 */
const KEEP_TIME_MOST = 1500;

/** Candles visible when a chart (re)loads; the rest is a scroll away. */
const VISIBLE = 120;
/** Empty space after the newest candle, in candles, so the chart doesn't feel cramped. */
const RIGHT_SPACE = 14;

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

type ChartProps = {
  /** Your best and worst hours (Mirror), shaded behind the candles. */
  hours?: HourBands | null;
  /**
   * Backtesting: show these past candles (the first `shown` of them) instead of
   * live prices. The backtest page moves `shown` forward; no live data, no
   * bar replay button, no date-range buttons.
   */
  backtest?: {
    bars: BacktestBar[];
    shown: number;
    /** What to show when these candles open, in candle numbers. Without it: the newest ones. */
    view?: LogicalRange;
  };
  /** A trade to shade behind the `backtest` candles, from its entry to its exit. */
  zones?: TradeZones;
  /**
   * Keeps this chart's drawings under a name of their own. Without it they are
   * the market's, the same on every chart of it. A mentor who draws on a student's
   * trade must not find those lines on their own Bitcoin chart, nor the other way round.
   */
  drawingsFor?: string;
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
  /** Numbered notes on exact spots, such as a mentor's words on a student's trade. */
  pins?: PinBoard;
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
  /** The very last thing in the toolbar: a button for a panel to the right of the chart. */
  toolbarEnd?: React.ReactNode;
  /**
   * Hide the top bar (timeframes, undo, zoom...). The page then shows the
   * timeframes in its own header instead (see TimeframePicker).
   */
  toolbarHidden?: boolean;
  onToolbarHiddenChange?: (hidden: boolean) => void;
  /** Multi-chart: render the drawing tools column here (full height, left of all charts). */
  toolsSlot?: HTMLElement | null;
  /** Multi-chart: render the toolbar here (the full-width bar above all charts). */
  toolbarSlot?: HTMLElement | null;
  /** Shown first in the top bar (Analysis mode: the market box, since the page bar is gone). */
  toolbarStart?: React.ReactNode;
  /**
   * Draw with the plain canvas instead of WebGL: big layouts (up to 16 charts)
   * would pass the browser's limit of fast canvases per page.
   */
  light?: boolean;
  /** Many charts on screen (more than 4): the date-range row under the chart is left out. */
  dense?: boolean;
  /**
   * A price alert at this price (the + beside the price). Separate from
   * `onPlace` so alerts still work in Analysis mode, where the order tools are hidden.
   */
  onAddAlert?: (price: number) => void;
  /** The + beside the price: get a limit or stop order ready there (never sent from the chart). */
  onPickLevel?: (side: "buy" | "sell", price: number) => void;
};

/** The chart, in a guard: if it breaks, the order panel and the trades carry on. */

/**
 * The view that shows a time span (from the old timeframe) on these candles:
 * from the candle at `from` up to `to`, or up to the newest one plus the usual
 * space on the right (`to` null). At most KEEP_TIME_MOST candles wide.
 */
function keptTimeView(
  data: readonly { time: number }[],
  kept: { from: number; to: number | null },
): { from: number; to: number } | null {
  const count = data.length;
  if (!count) return null;
  const indexOf = (time: number) => {
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (data[mid].time <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const to = kept.to === null ? count + RIGHT_SPACE : indexOf(kept.to);
  const from = Math.max(to - KEEP_TIME_MOST, indexOf(kept.from));
  return { from, to: Math.max(to, from + 10) };
}

/** Two views within a candle of each other (you haven't scrolled or zoomed since). */
function sameView(a: { from: number; to: number }, b: { from: number; to: number }) {
  return Math.abs(a.from - b.from) < 1 && Math.abs(a.to - b.to) < 1;
}

export function TradeChart(props: ChartProps) {
  return (
    <ChartGuard>
      <Chart {...props} />
    </ChartGuard>
  );
}

function Chart({
  symbol,
  displayName,
  interval,
  onIntervalChange,
  lines,
  placeMode = null,
  onPlaceModeChange,
  onPlace,
  markers,
  pins,
  focusRange,
  onUseLevels,
  riskAmount,
  quote,
  onQuickTrade,
  compact = false,
  showLegend = true,
  toolbarExtra,
  toolbarEnd,
  toolbarHidden = false,
  onToolbarHiddenChange,
  toolsSlot,
  toolbarSlot,
  toolbarStart,
  light = false,
  dense = false,
  onAddAlert,
  onPickLevel,
  backtest,
  zones,
  drawingsFor,
  hours,
}: ChartProps) {
  /** Where the drawings are kept. */
  const drawn = drawingsFor ?? symbol;
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ChartApi | null>(null);
  const candlesRef = useRef<CandleSeries | null>(null);
  const hoursShadeRef = useRef<HoursShade | null>(null);
  const sessionBandsRef = useRef<SessionBands | null>(null);
  const volumeRef = useRef<VolumeSeries | null>(null);
  const velaRef = useRef<VelaEngine | null>(null);
  const [chartStatus, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const backtestMode = backtest !== undefined;
  const status = backtest?.bars.length === 0 ? "loading" : chartStatus;
  /** Why the chart couldn't load, when we know (e.g. forex not connected yet). */
  const [problem, setProblem] = useState<string | null>(null);
  /** Saved candles on screen: fresh ones on the way, or not coming. */
  const [savedCandles, setSavedCandles] = useState<"catching-up" | "stale" | null>(null);
  // Forex trades Sunday 22:00 UTC to Friday 22:00 UTC; say so at the weekend.
  const now = useNow();
  const forexClosed = isForex(symbol) && now > 0 && !forexOpen(now);
  /** Bumped by "Try again" to reload the candles. */
  const [reloadKey, setReloadKey] = useState(0);
  /**
   * Bumped once the chart object exists. Everything put on the chart waits for it.
   */
  const [chartGen, setChartGen] = useState(0);

  // ---- Drawing tools (left column + overlay) ----
  const [drawTool, setDrawTool] = useState<ChartTool>("cursor");
  // A click that places a pin can't also draw: the tool in hand is put down first.
  const isPlacingPin = !!pins?.isPlacing;
  const [wasPlacingPin, setWasPlacingPin] = useState(false);
  if (isPlacingPin !== wasPlacingPin) {
    setWasPlacingPin(isPlacingPin);
    if (isPlacingPin) setDrawTool("cursor");
  }
  const history = useDrawingHistory(drawn);

  // ---- Bar replay (like TradingView): cut the chart at a past candle, then
  // reveal the later candles one by one, to practise a strategy as it played out.
  const [replayState, setReplay] = useState<Replay | null>(null);
  const replayKey = `${symbol}|${interval}`;
  // A replay belongs to one market + timeframe; switching away ends it.
  const replay = replayState?.key === replayKey ? replayState : null;
  const [cutHover, setCutHover] = useState<{ x: number; y: number; axis: number } | null>(null);
  const [magnet, setMagnet] = useLocalPref<boolean>("jaguar-draw-magnet", false);
  // Candle colours (green & red, ash & black, white & black), same for every chart.
  const [candleStyle, setCandleStyle] = useLocalPref<string>("jaguar-candle-style", "color");
  // Chart type (candles, Heikin Ashi, line...) and indicators, same for every chart.
  const [chartType, setChartType] = useLocalPref<string>("jaguar-chart-type", "candles");
  const [indicatorsRaw, setIndicatorsRaw] = useLocalPref<string>("jaguar-indicators", "");
  const indicators = readIndicators(indicatorsRaw);
  const setIndicators = (s: typeof indicators) => setIndicatorsRaw(JSON.stringify(s));
  // Vela's own indicators.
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
  const [showSessions, setShowSessions] = useLocalPref<boolean>("jaguar-show-sessions", true);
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
  const savedPos = parseStored<{ x?: unknown; y?: unknown }>(favPosRaw, {});
  const favPos =
    typeof savedPos.x === "number" && typeof savedPos.y === "number"
      ? { x: savedPos.x, y: savedPos.y }
      : null;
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

  // Alt+B and the board button: the whiteboard on or off, back to the chart type you had.
  const [beforeBoard, setBeforeBoard] = useLocalPref<string>(BOARD_RETURN_PREF, "candles");
  const toggleBoardMode = () => {
    const next = toggleBoard(chartType, beforeBoard);
    setBeforeBoard(next.before);
    setChartType(next.type);
  };

  // Log, percent and inverted price scale (Alt+L, Alt+P, Alt+I, and the buttons under the chart).
  const [scaleRaw, setScaleRaw] = useLocalPref<string>(PRICE_SCALE_PREF, "");
  const priceScale = readPriceScale(scaleRaw);
  const flipScale = (which: keyof PriceScale) =>
    setScaleRaw(JSON.stringify(toggleScale(priceScale, which)));
  useEffect(() => {
    chartRef.current?.setPriceScale(readPriceScale(scaleRaw));
  }, [scaleRaw, chartGen]);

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
      if (redo ? redoDrawings(drawn) : undoDrawings(drawn)) setSelectedDrawing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawn, compact]);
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
    const list = getDrawings(drawn);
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
    if (ok) saveDrawings(drawn, []);
  }
  /** Teaching: clear every brush and highlighter stroke here in one click (undo brings them back). */
  function wipePenStrokes() {
    const pen = new Set(["freehand", "highlighter"]);
    const list = getDrawings(drawn);
    const kept = list.filter((d) => !(d.type === "vela" && pen.has(d.doc.type)));
    if (kept.length !== list.length) saveDrawings(drawn, kept);
  }
  const tick = useLiveTick(symbol);

  // ---- Vela's drawing tools: our icons pick them up, our list keeps what they draw ----
  const [savedDrawings] = useDrawings(drawn);
  const [newDrawings] = useLocalPref<string>(NEW_DRAWING_TIMEFRAMES_PREF, "all");
  // Read by Vela's change listener without re-registering it.
  const intervalRef = useRef(interval);
  const newDrawingsRef = useRef<TimeframeChoice>("all");
  useEffect(() => {
    intervalRef.current = interval;
    newDrawingsRef.current = (TIMEFRAME_CHOICES as readonly string[]).includes(newDrawings)
      ? (newDrawings as TimeframeChoice)
      : "all";
  }, [interval, newDrawings]);
  const velaTool = velaToolFor(drawTool);
  /** What Vela is showing, so a change it made itself isn't sent back to it. */
  const velaShown = useRef("");
  /** Where those drawings are kept. */
  const velaKept = useRef(drawn);
  useEffect(() => {
    const tools = velaRef.current?.drawings;
    if (!tools) return;
    const docs = toDocs(savedDrawings, drawHidden, interval);
    const key = drawn + JSON.stringify(docs);
    velaKept.current = drawn;
    if (velaShown.current === key) return;
    velaShown.current = key;
    tools.show(docs);
    if (docs.some((d) => d.id === selectedRef.current)) tools.select(selectedRef.current);
  }, [savedDrawings, drawHidden, drawn, interval, chartGen]);
  useEffect(() => {
    velaRef.current?.drawings.listen({
      changed: (docs, held) => {
        const kept = velaKept.current;
        const tf = intervalRef.current;
        const list = mergeDocs(getDrawings(kept), docs, drawHidden, held, {
          interval: tf,
          newIntervals: intervalsFor(newDrawingsRef.current, tf),
        });
        velaShown.current = kept + JSON.stringify(toDocs(list, drawHidden, tf));
        saveDrawings(kept, list);
      },
      disarmed: () => setDrawTool("cursor"),
      selected: (id) => {
        // Nothing picked in Vela says nothing about a drawing of ours.
        const was = getDrawings(velaKept.current).find((d) => d.id === selectedRef.current);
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
    const ours = !getDrawings(drawn).some((d) => d.id === selectedDrawing && d.type === "vela");
    velaRef.current?.drawings.select(ours ? null : selectedDrawing);
  }, [selectedDrawing, drawn, chartGen]);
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

  // ---- Create the chart (it keeps its own theme) ----
  const firstMarket = useRef({ symbol, interval });
  useEffect(() => {
    firstMarket.current = { symbol, interval };
  }, [symbol, interval]);
  const btDrawnRef = useRef<Revealed | null>(null);
  /** The market and timeframe on screen, to keep the same time when the timeframe changes. */
  const shownMarket = useRef<{ symbol: string; interval: string } | null>(null);
  // "Try again" (reloadKey) builds it afresh.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let gone = false;
    let made: VelaEngine | null = null;
    import("@/features/charting/vela-engine")
      .then(({ createVelaEngine }) =>
        gone
          ? null
          : createVelaEngine(el, firstMarket.current, { given: backtestMode, small: light }),
      )
      .then((engine) => {
        if (!engine) return;
        if (gone) return engine.destroy();
        made = engine;
        velaRef.current = engine;
        velaShown.current = "";
        btDrawnRef.current = null;
        hoursShadeRef.current = new HoursShade(engine.chart, engine.candles);
        sessionBandsRef.current = new SessionBands(engine.chart, engine.candles);
        chartRef.current = engine.chart;
        candlesRef.current = engine.candles;
        volumeRef.current = engine.volume;
        engine.volume.show(showVolumeRef.current);
        setChartGen((g) => g + 1);
      })
      .catch((error: unknown) => {
        console.error("[chart] didn't start:", error);
        if (!gone) setStatus("error");
      });
    return () => {
      gone = true;
      velaRef.current = null;
      chartRef.current = candlesRef.current = volumeRef.current = null;
      hoursShadeRef.current = null;
      sessionBandsRef.current = null;
      made?.destroy();
    };
  }, [backtestMode, reloadKey, light]);

  // ---- The chart's background (candle-style menu) ----
  const [chartBackground, setChartBackground] = useLocalPref<string>(
    CHART_BACKGROUND_PREF,
    "jaguar",
  );
  /** The background's colour, or null for Jaguar's own: black and white candles take their ink from it. */
  const chosenBackground = backgroundColor(chartBackground);

  // ---- Volume colours follow the candle style ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const p = onBackground(readPalette(el), chosenBackground);
    velaRef.current?.setVolumeColors(
      withAlpha(volumeBase(candleStyle, p, true), 0.35),
      withAlpha(volumeBase(candleStyle, p, false), 0.35),
    );
  }, [candleStyle, chosenBackground, chartGen]);

  // Chart type + indicators (they also set the candles' own colours).
  useChartStudies({
    chartRef,
    candlesRef,
    volumeRef,
    containerRef,
    chartGen,
    chartType: chartType as ChartType,
    candleStyle,
    background: chosenBackground,
    indicators,
  });

  // The whiteboard hides Vela's indicators on the chart; the saved list is untouched.
  const board = chartType === "whiteboard";
  useEffect(() => {
    velaRef.current?.setIndicators(board ? hiddenStudies(velaStudies) : velaStudies);
  }, [velaStudies, chartGen, board]);
  useEffect(() => {
    velaRef.current?.onIndicators(
      board ? (list) => setVelaStudies(keepSavedVisibility(list, velaStudies)) : setVelaStudies,
    );
  }, [setVelaStudies, chartGen, board, velaStudies]);

  useEffect(() => {
    showVolumeRef.current = showVolume;
    volumeRef.current?.show(showVolume);
  }, [showVolume, chartGen]);

  // ---- Cursor style: Cross shows crosshair lines; Dot and Arrow hide them ----
  useEffect(() => {
    chartRef.current?.showCrosshair(cursorStyle === "cross");
  }, [cursorStyle, chartGen]);

  // ---- Backtesting: the page's past candles, revealed one at a time ----
  const btSource = backtest?.bars;
  const btBars = useMemo(
    () => btSource?.map((b) => ({ ...b, time: b.time * 1000, volume: b.volume ?? 0 })),
    [btSource],
  );
  const btShown = backtest?.shown ?? 0;
  const btView = useRef(backtest?.view);
  useEffect(() => {
    btView.current = backtest?.view;
  });
  useEffect(() => {
    const engine = velaRef.current;
    if (!btBars?.length || !engine) return;
    const shown = Math.max(1, Math.min(btShown, btBars.length));
    const key = `${symbol}|${interval}`;
    // One more revealed, or the last candle grew: added in place, so the view
    // stays where the trader scrolled to. Anything else starts over.
    const more = nextBars(btDrawnRef.current, key, btBars, shown);
    btDrawnRef.current = { key, bars: btBars, shown };
    if (more) return more.forEach((b) => engine.addBar(b));
    void engine.setBars(btBars.slice(0, shown), interval).then((ok) => {
      if (!ok || velaRef.current !== engine) return;
      engine.chart
        .timeScale()
        .setVisibleLogicalRange(
          btView.current ?? { from: shown - VISIBLE * 0.75, to: shown + VISIBLE * 0.25 },
        );
      setStatus("ready");
    });
  }, [btBars, btShown, symbol, interval, chartGen]);

  // ---- A trade shaded behind those candles ----
  const zonesNow = useRef<Parameters<typeof paintTradeZones>[3] | null>(null);
  const redrawZones = useRef<() => void>(() => {});
  useEffect(() => {
    zonesNow.current = zones && btBars ? { trade: zones, bars: btBars, shown: btShown } : null;
    redrawZones.current();
  }, [zones, btBars, btShown]);
  const hasZones = !!zones;
  useEffect(() => {
    const [chart, candles, el] = [chartRef.current, candlesRef.current, containerRef.current];
    if (!hasZones || !chart || !candles || !el) return;
    const palette = readPalette(el);
    redrawZones.current = candles.drawBehind((g, ratio) => {
      if (zonesNow.current)
        paintTradeZones(g, ratio, { chart, candles, palette }, zonesNow.current);
    });
    return () => {
      redrawZones.current = () => {};
    };
  }, [hasZones, chartGen]);

  // ---- Live: the chart loads candles itself. Ask for the market, then set the view ----
  useEffect(() => {
    const engine = velaRef.current;
    if (!engine || backtestMode) return;
    let cancelled = false;
    setProblem(null);
    setStatus("loading");
    const range = rangeRef.current;
    rangeRef.current = null;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setStatus("error");
    }, 15_000);
    setSavedCandles(null);
    // Same market, new timeframe: remember the time on screen to show it again.
    const before = shownMarket.current;
    shownMarket.current = { symbol, interval };
    let keepTime: { from: number; to: number | null } | null = null;
    if (before?.symbol === symbol && before.interval !== interval) {
      const view = engine.chart.timeScale().getVisibleLogicalRange();
      const old = engine.candles.data();
      if (view && old.length) {
        const timeAt = (i: number) =>
          old[Math.max(0, Math.min(old.length - 1, Math.round(i)))].time;
        // Up to the newest candle: keep following it (null = "the end").
        keepTime = {
          from: timeAt(view.from),
          to: view.to >= old.length - 1 ? null : timeAt(view.to),
        };
      }
    }
    // Keeping the same time on screen after a timeframe change: load enough history to reach it.
    const barMsNow = intervalSpec(interval)?.ms ?? 0;
    const wantBars =
      keepTime && barMsNow ? (Date.now() - keepTime.from * 1000) / barMsNow + 50 : undefined;
    /** The view set for the kept time, to tell later whether you've moved the chart since. */
    let keptView: { from: number; to: number } | null = null;
    /** Show the time from the old timeframe on the candles loaded now. */
    const showKeptTime = (kept: { from: number; to: number | null }) => {
      const view = keptTimeView(engine.candles.data(), kept);
      if (!view) return;
      engine.chart.timeScale().setVisibleLogicalRange(view);
      keptView = view;
    };
    engine.onFreshness((state) => {
      if (cancelled) return;
      if (state !== "arrived") return setSavedCandles(state);
      // Swap the fresh candles in, keeping the view the same distance from the newest one.
      const scale = engine.chart.timeScale();
      const view = scale.getVisibleLogicalRange();
      const before = engine.candles.data().length;
      // Saved candles can be hours old, so their positions don't match the fresh ones'
      // times: a kept time you haven't moved away from is shown again by time.
      const stillKept = keepTime && keptView && view && sameView(view, keptView) ? keepTime : null;
      void engine.reload(wantBars).then((ok) => {
        if (cancelled || !ok) return;
        if (stillKept) showKeptTime(stillKept);
        else {
          const moved = engine.candles.data().length - before;
          if (view) scale.setVisibleLogicalRange({ from: view.from + moved, to: view.to + moved });
        }
        setSavedCandles(null);
      });
    });
    void engine.load(symbol, interval, wantBars).then((ok) => {
      if (cancelled) return;
      window.clearTimeout(timeout);
      if (!ok) {
        // Forex sources say why in plain words; other messages are for developers.
        const why = engine.problem();
        setProblem(why?.startsWith("Forex") ? why : null);
        return setStatus("error");
      }
      const count = engine.candles.data().length;
      if (range) showRange(engine.chart, range);
      else if (keepTime && count) showKeptTime(keepTime);
      else
        engine.chart
          .timeScale()
          .setVisibleLogicalRange({ from: count - VISIBLE, to: count + RIGHT_SPACE });
      setStatus("ready");
    });
    return () => {
      cancelled = true;
      engine.onFreshness(null);
      window.clearTimeout(timeout);
    };
  }, [symbol, interval, chartGen, backtestMode]);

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

  // ---- Asia, London and New York sessions: thin lines along the bottom ----
  useEffect(() => {
    const el = containerRef.current;
    const bands = sessionBandsRef.current;
    if (!el || !bands) return;
    const p = readPalette(el);
    bands.set(showSessions && !compact, intervalSpec(interval)?.ms ?? 0, {
      Asia: withAlpha(p.muted, 0.55),
      London: withAlpha(p.brand, 0.7),
      "New York": withAlpha(TP_BLUE, 0.6),
      text: withAlpha(p.muted, 0.9),
    });
  }, [showSessions, compact, interval, chartGen]);

  // ---- Bar replay: show the candles up to the cut, step forward on a timer ----
  const shownRef = useRef(0);
  useEffect(() => {
    const engine = velaRef.current;
    if (!engine || status !== "ready" || !replay) {
      shownRef.current = 0;
      return;
    }
    if (replay.phase === "select") {
      // Picking a (new) start: every candle shows again, so any one can be picked.
      if (shownRef.current) engine.replayStop();
      shownRef.current = 0;
      return;
    }
    const n = replay.shown;
    if (shownRef.current && n === shownRef.current + 1) engine.replayStep();
    else if (n !== shownRef.current)
      void engine.replayTo(replay.candles[n - 1].time * 1000).then(() => {
        if (velaRef.current === engine)
          engine.chart
            .timeScale()
            .setVisibleLogicalRange({ from: n - VISIBLE * 0.75, to: n + VISIBLE * 0.25 });
      });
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
            : r.shown >= r.candles.length
              ? { ...r, playing: false }
              : { ...r, shown: r.shown + 1 },
        ),
      1000 / replaySpeed,
    );
    return () => window.clearInterval(id);
  }, [replayPlaying, replaySpeed]);

  function startReplay() {
    const candles = candlesRef.current;
    if (!candles || status !== "ready") return;
    setPlaceModeOff();
    setReplay({
      key: replayKey,
      candles: candles.data().slice(),
      phase: "select",
      shown: 0,
      playing: false,
      speed: 1,
    });
  }
  function exitReplay() {
    setReplay(null);
    setCutHover(null);
    velaRef.current?.replayStop(); // back to the live chart, with the candles made meanwhile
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
    const total = replay.candles.length;
    const shown = Math.max(2, Math.min(total, Math.round(logical) + 1));
    setCutHover(null);
    setReplay({ ...replay, phase: "play", shown, playing: false });
  }
  const replayBar = replay?.phase === "play" ? replay.candles[replay.shown - 1] : undefined;
  const replayAtEnd = replay?.phase === "play" && replay.shown >= replay.candles.length;

  // ---- Price lines: the order ticket's levels + every open position's levels ----
  // Redrawn when any line's price / title changes (compared as a string key, so a
  // new array with the same lines doesn't redraw). Lines with `onMove` can be
  // dragged up and down; the change is reported once, when the drag ends.
  const drawnRef = useRef(new Map<string, { line: PriceLine; spec: ChartLine }>());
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
          dashed: spec.style === "ticket",
          tag: !crowded,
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
    const candles = candlesRef.current;
    if (!el || !candles) return;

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
      out.push({ t: d.time * 1000, o: d.open, h: d.high, l: d.low, c: d.close });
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
      drawings: getDrawings(drawn).length,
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
      case "candles-csv":
        return saveFile(
          candlesFileName(displayName, interval),
          "text/csv",
          toCsv(candlesTable(getChartBars(), displayName, interval)),
        );
      case "strategy-bad":
        return void addToStrategy(true);
      case "fullscreen":
        return toggleFullscreen();
      case "shortcuts":
        return setHelpOpen(true);
      case "remove-alerts":
        return removable.filter((l) => l.kind === "alert").forEach((l) => l.onRemove?.());
      case "remember":
      case "avoid-long":
      case "avoid-short":
      case "missed-long":
      case "missed-short": {
        if (menu.time === null) return;
        const bars = getChartBars();
        const setup = rememberMoment(
          bars,
          menu.time,
          symbol,
          interval,
          a === "missed-long" || a === "missed-short" ? "missed" : "chart",
          // A lost long means price then went down: the setup is the move that followed.
          a === "missed-long" || a === "avoid-short"
            ? "long"
            : a === "missed-short" || a === "avoid-long"
              ? "short"
              : undefined,
          a.startsWith("avoid"),
        );
        setHuntSaved(
          setup
            ? {
                text: a.startsWith("avoid")
                  ? `Hunt will warn you when this shows up: ${setup.name}`
                  : `Saved to Hunt: ${setup.name}`,
                href: "/hunt",
                link: "Open Hunt",
              }
            : { text: "Pick a candle with some history before it." },
        );
        window.setTimeout(() => setHuntSaved(null), 3500);
        return;
      }
      case "copy-drawing": {
        const d = getDrawings(drawn).find((x) => x.id === menu.drawingId);
        if (d) copyDrawing(drawn, d);
        return;
      }
      case "draw-again": {
        const d = getDrawings(drawn).find((x) => x.id === menu.drawingId);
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
        saveDrawings(drawn, [...getDrawings(drawn), copy]);
        setSelectedDrawing(copy.id);
        return;
      }
      case "to-strategy":
        return void addToStrategy();
      case "remove-drawings":
        if (menu.drawings === 1) return saveDrawings(drawn, []);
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
  /** The chart's own drawing under a spot: our filled boxes let its clicks through. */
  const velaAt = useCallback(
    (x: number, y: number) => velaRef.current?.drawings.at(x, y) ?? null,
    [],
  );

  // ---- The chart's background (candle-style menu; declared above, with the candle colours) ----
  useEffect(() => {
    velaRef.current?.setBackground(backgroundColor(chartBackground));
  }, [chartBackground, chartGen]);

  // ---- TradingView-style helpers: jaguar at the start, back to your place, background text, + at the price ----
  const extras = useMemo(
    () => ({
      get: () => ({ chart: chartRef.current, candles: candlesRef.current }),
      gen: chartGen,
    }),
    [chartGen],
  );
  const [watermarkRaw] = useLocalPref<string>(watermarkKey(symbol), "");
  const watermark = useMemo(() => readWatermark(watermarkRaw), [watermarkRaw]);
  const [inkColor, setInkColor] = useState("#888888");
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const read = () => setInkColor(readPalette(el).foreground || "#888888");
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);
  useWatermark(extras, watermark, inkColor);
  /** A horizontal line from the +: a Vela line in your drawings list. */
  function addHorizontalLine(price: number) {
    const last = candlesRef.current?.data().at(-1)?.time;
    const time = (last ?? Date.now() / 1000) * 1000;
    const id = newDrawingId();
    saveDrawings(drawn, [
      ...getDrawings(drawn),
      {
        id,
        type: "vela",
        a: { time: time / 1000, price },
        doc: {
          id,
          type: "hline",
          paneId: "price",
          anchors: [{ time, price }],
          style: { lineColor: "#2962ff", lineWidth: 1 },
          locked: false,
          visible: true,
        },
      } as Drawing,
    ]);
  }

  function zoom(factor: number) {
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    if (!ts || !range) return;
    const span = Math.min(MOST_VISIBLE, Math.max(10, (range.to - range.from) * factor));
    ts.setVisibleLogicalRange({ from: range.to - span, to: range.to });
  }
  function resetView() {
    const ts = chartRef.current?.timeScale();
    const count = candlesRef.current?.data().length ?? 0;
    if (ts && count) ts.setVisibleLogicalRange({ from: count - VISIBLE, to: count + RIGHT_SPACE });
    chartRef.current?.autoScale();
  }
  /** The chart with your own drawings on it (chart-picture.ts). */
  const takePicture = async () => {
    const shot = await velaRef.current?.picture();
    return shot ? withDrawings(shot, rootRef.current) : shot;
  };
  async function screenshot() {
    const canvas = await takePicture();
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "jaguar-" + displayName.replace("/", "") + "-" + interval + ".png";
    link.click();
  }
  /** One tap: a picture of this chart goes into your strategy's example pictures. */
  async function addToStrategy(bad = false) {
    const shot = await takePicture();
    if (!shot) return;
    const scale = Math.min(1, 1400 / shot.width);
    const small = document.createElement("canvas");
    small.width = Math.round(shot.width * scale);
    small.height = Math.round(shot.height * scale);
    small.getContext("2d")?.drawImage(shot, 0, 0, small.width, small.height);
    const res = addExample(small.toDataURL("image/jpeg", 0.78), bad);
    setHuntSaved(
      res.ok
        ? {
            text: bad ? `Added to ${res.plan.name} as a bad setup` : `Added to ${res.plan.name}`,
            href: "/plan",
            link: "See it",
          }
        : res.reason === "full"
          ? {
              text: "This browser has no room left for pictures. Remove an old one first.",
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

  // ---- Keyboard shortcuts, the same as TradingView's (chart-shortcuts.ts) ----
  const [typedInterval, setTypedInterval] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [indicatorsSignal, setIndicatorsSignal] = useState(0);
  /** Alt+S: a picture of the chart on the clipboard, ready to paste; saved as a file if the browser says no. */
  async function copyPicture() {
    const canvas = await takePicture();
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
      if (!blob || !navigator.clipboard?.write) throw new Error("no clipboard");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      notify({
        tone: "neutral",
        title: "Chart picture copied",
        detail: "Paste it anywhere (Ctrl+V).",
      });
    } catch {
      void screenshot();
    }
  }
  /** Alt+G: the candle at that time in the middle of the screen, or why it can't be shown. */
  function goToDate(timeSec: number): string | null {
    const times = (candlesRef.current?.data() ?? []).map((c) => c.time);
    const jump = rangeForDate(times, timeSec);
    if (jump.ok) {
      chartRef.current?.timeScale().setVisibleLogicalRange(jump.range);
      return null;
    }
    if (jump.reason === "before" && jump.firstTime)
      return `This timeframe's candles start on ${new Date(jump.firstTime * 1000).toUTCString().slice(5, 16)}. Pick a later date, or a bigger timeframe to go further back.`;
    if (jump.reason === "after") return "That's in the future: there are no candles there yet.";
    return "The candles are still loading. Try again in a moment.";
  }
  const moveView = (next: (r: LogicalRange) => LogicalRange) => {
    const ts = chartRef.current?.timeScale();
    const r = ts?.getVisibleLogicalRange();
    if (ts && r) ts.setVisibleLogicalRange(next(r));
  };
  const SCALE_NAMES = {
    log: "Logarithmic scale",
    percent: "Percent scale",
    invert: "Inverted scale",
  };
  const SCALE_KEYS = { log: "Alt+L", percent: "Alt+P", invert: "Alt+I" };
  function runChartCommand(c: ChartCommand) {
    switch (c.type) {
      case "tool":
        return setDrawTool(c.tool);
      case "board":
        return toggleBoardMode();
      case "keepDrawing": {
        const on = !keepDrawing;
        setKeepDrawing(on);
        return notify({
          tone: "neutral",
          title: on ? "Keep drawing on" : "Keep drawing off",
          detail: on
            ? "The tool stays on after each drawing. Esc puts it down."
            : "Each tool goes back to the pointer after one drawing.",
        });
      }
      case "reset":
        return resetView();
      case "log":
      case "percent":
      case "invert": {
        const on = !priceScale[c.type];
        flipScale(c.type);
        return notify({
          tone: "neutral",
          title: `${SCALE_NAMES[c.type]} ${on ? "on" : "off"}`,
          detail: `Press ${SCALE_KEYS[c.type]} again to switch it ${on ? "off" : "on"}.`,
        });
      }
      case "snapshot":
        return void copyPicture();
      case "goToDate":
        return setDateOpen(true);
      case "hideDrawings":
        return setDrawHidden(!drawHidden);
      case "fullscreen":
        return toggleFullscreen();
      case "indicators":
        return setIndicatorsSignal((n) => n + 1);
      case "help":
        return setHelpOpen(true);
      case "pan":
        return moveView((r) => panRange(r, c.bars));
      case "panFar":
        return moveView((r) => panFarRange(r, c.direction));
      case "zoom":
        return moveView((r) => zoomRange(r, c.direction));
      case "interval":
        return setTypedInterval(c.text);
    }
  }
  useChartKeys(!compact, selectedDrawing !== null, runChartCommand);

  // ---- Hunt just spotted one of your setups here: an arrow the way price went last time ----
  const hunt = useHunt();
  const huntNow = useNow();
  const spotted =
    !compact && !backtestMode && !replay && huntNow
      ? freshPrey(
          hunt.matches,
          hunt.setups,
          symbol,
          interval,
          intervalSpec(interval)?.ms ?? 60_000,
          huntNow,
        )
      : null;
  const huntMarkKey = spotted ? `${spotted.match.id}|${spotted.match.time}` : "";

  // ---- Trade markers (entry / exit arrows), snapped to the candle they happened in ----
  const markersKey = JSON.stringify(markers ?? []);
  useEffect(() => {
    const engine = velaRef.current;
    const el = containerRef.current;
    if (!engine || !el || status !== "ready") return;
    const ms = intervalSpec(interval)?.ms ?? 0;
    if (!ms) return engine.setMarkers([]); // monthly candles: lengths vary, skip markers
    const p = readPalette(el);
    const list = (markers ?? [])
      .map((m): Marker => {
        const time = bucketStart(m.time, ms) / 1000;
        const color = m.tone === "profit" ? p.profit : m.tone === "loss" ? p.loss : p.foreground;
        if (m.kind === "event")
          return {
            time,
            position: "aboveBar",
            shape: "square",
            color: p.brand,
            text: m.text,
          };
        return m.kind === "entry"
          ? {
              time,
              position: m.side === "buy" ? "belowBar" : "aboveBar",
              shape: m.side === "buy" ? "arrowUp" : "arrowDown",
              color,
              text: m.text,
            }
          : {
              time,
              // A buy's exit label goes above, a sell's below (away from the entry arrow).
              position: m.side === "buy" ? "aboveBar" : "belowBar",
              shape: "circle",
              color,
              text: m.text,
              ...(m.price !== undefined ? { price: m.price } : {}),
            };
      })
      .sort((a, b) => a.time - b.time);
    if (spotted) {
      const up = spotted.setup.direction === "long";
      list.push({
        time: bucketStart(spotted.match.time, ms) / 1000,
        position: up ? "belowBar" : "aboveBar",
        shape: up ? "arrowUp" : "arrowDown",
        color: p.brand,
        text: lastTimeLabel(spotted.setup),
      });
    }
    engine.setMarkers(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markersKey and huntMarkKey stand in for `markers` and `spotted`
  }, [markersKey, huntMarkKey, status, interval, chartGen]);

  // ---- Scroll to a trade when one is selected ----
  useEffect(() => {
    const ts = chartRef.current?.timeScale();
    if (!ts || !focusRange || status !== "ready") return;
    const ms = intervalSpec(interval)?.ms || 3_600_000;
    const pad = ms * 25; // some candles of context on each side
    try {
      ts.setVisibleRange({
        from: (focusRange.from - pad) / 1000,
        to: (Math.max(focusRange.to, focusRange.from) + pad) / 1000,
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
      {/* Multi-chart: the selected chart's toolbar goes in the one bar across
          the top of the layout (toolbarSlot), like TradingView. */}
      {portalTo(
        toolbarSlot,
        <div
          className={cn(
            "border-border @container relative shrink-0 border-b px-2",
            toolbarHidden && "hidden",
          )}
        >
          {/* On a narrow chart (a split layout) the tools go on lines of their own. */}
          <div className="flex min-h-10 items-center gap-1 @max-[40rem]:flex-wrap @max-[40rem]:gap-y-0 @max-[40rem]:py-1">
            {toolbarStart}
            <TimeframePicker
              interval={interval}
              onChange={(v) => {
                learnShortcut("interval");
                onIntervalChange(v);
              }}
              forex={isForex(symbol)}
              allowCustom={!backtestMode}
            />

            {onPlace && (
              <>
                <span className="bg-border mx-1.5 h-4 w-px @max-[26rem]:hidden" aria-hidden />
                {/* Place on chart: pick a level, then click the chart at the price you want */}
                <div
                  role="group"
                  aria-label="Place on chart"
                  className="flex items-center gap-0.5 @max-[26rem]:hidden"
                >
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

            <div className="ml-auto flex shrink-0 items-center gap-0.5 @max-[40rem]:shrink @max-[40rem]:flex-wrap @max-[40rem]:justify-end">
              {!compact && (
                <>
                  {!backtestMode && (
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
                  )}
                  {/* Undo / redo always show; on a narrow chart the object tree hides
                  (it's also in the right-click menu: "Everything on this chart"). */}
                  <span className="bg-border mx-1 h-4 w-px" aria-hidden />
                  <ToolButton
                    label="Undo (Ctrl+Z)"
                    onClick={() => undoDrawings(drawn) && setSelectedDrawing(null)}
                    disabled={!history.canUndo}
                  >
                    <Undo2 className="size-4" />
                  </ToolButton>
                  <ToolButton
                    label="Redo (Ctrl+Y)"
                    onClick={() => redoDrawings(drawn) && setSelectedDrawing(null)}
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
              {!compact && !backtestMode && status === "ready" && !replay && (
                <HuntEye symbol={symbol} interval={interval} getBars={getChartBars} />
              )}
              <IndicatorsMenu
                openSignal={indicatorsSignal}
                value={indicators}
                onChange={setIndicators}
                vela={{
                  list: velaStudies,
                  onChange: setVelaStudies,
                  onSettings: (id) => velaRef.current?.openIndicator(id),
                }}
              />
              <ChartTypeMenu type={chartType as ChartType} onChange={setChartType} />
              {!compact && (
                <ToolButton
                  label={
                    board
                      ? `Back to the candles (${BOARD_SHORTCUT})`
                      : `Board: hide the candles to draw your model (${BOARD_SHORTCUT})`
                  }
                  onClick={() => {
                    learnShortcut("board");
                    toggleBoardMode();
                  }}
                  active={board}
                >
                  <Presentation className="size-4" />
                </ToolButton>
              )}
              {!compact && board && <BoardToPlanMenu takePicture={takePicture} />}
              {!compact && (
                <WatermarkMenu
                  symbol={symbol}
                  market={displayName}
                  marketName={marketInfo(symbol)?.name}
                />
              )}
              <CandleStyleMenu
                style={candleStyle}
                onChange={setCandleStyle}
                showVolume={showVolume}
                onShowVolumeChange={setShowVolume}
                showHours={hours ? showHours : undefined}
                onShowHoursChange={setShowHours}
                showSessions={showSessions}
                onShowSessionsChange={setShowSessions}
                background={chartBackground}
                onBackgroundChange={setChartBackground}
              />
              <span className="contents @max-[68rem]:hidden">
                <span className="bg-border mx-1 h-4 w-px" aria-hidden />
                <ToolButton
                  label="Save chart image (Alt+S copies it instead)"
                  onClick={() => {
                    learnShortcut("picture");
                    void screenshot();
                  }}
                >
                  <Camera className="size-4" />
                </ToolButton>
              </span>
              {!compact && (
                <ToolButton label="Keyboard shortcuts (Ctrl+/)" onClick={() => setHelpOpen(true)}>
                  <Keyboard className="size-4" />
                </ToolButton>
              )}
              <ToolButton
                label={`${fullscreen ? "Exit fullscreen" : "Fullscreen"} (Alt+Enter)`}
                onClick={() => {
                  learnShortcut("fullscreen");
                  toggleFullscreen();
                }}
              >
                {fullscreen ? <Minimize className="size-4" /> : <Expand className="size-4" />}
              </ToolButton>
              {toolbarEnd}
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
        </div>,
      )}

      {/* ---- Drawing tools column + chart canvas ---- */}
      <div className="flex min-h-0 flex-1">
        {!compact &&
          portalTo(
            toolsSlot,
            <DrawingToolbar
              tool={drawTool}
              onToolChange={(t) => {
                learnShortcut(`tool:${t}`);
                setDrawTool(t);
              }}
              cursorStyle={cursorStyle as CursorStyle}
              onCursorStyleChange={setCursorStyle}
              magnet={magnet}
              onMagnetChange={setMagnet}
              keepDrawing={keepDrawing}
              onKeepDrawingChange={setKeepDrawing}
              locked={drawLocked}
              onLockedChange={setDrawLocked}
              hidden={drawHidden}
              onHiddenChange={(h) => {
                learnShortcut("hideDrawings");
                setDrawHidden(h);
              }}
              hasSelection={selectedDrawing !== null}
              onDelete={deleteDrawings}
              onWipePen={wipePenStrokes}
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
          {status === "ready" && !compact && (
            <>
              <HistoryStart {...extras} />
              {cursorStyle === "demo" && <DemoClicks box={containerRef} />}
              {!replay && <LongPressValues apis={extras} box={containerRef} format={formatQuote} />}
              {!backtestMode && <BackToPlace {...extras} />}
              {!replay && (
                <CrosshairPlus
                  apis={extras}
                  box={containerRef}
                  format={formatQuote}
                  onAlert={backtestMode ? undefined : onAddAlert}
                  onLine={addHorizontalLine}
                  onOrder={backtestMode ? undefined : onPickLevel}
                  orderAt={(side, price) => (quote ? orderForLevel(side, price, quote) : null)}
                />
              )}
            </>
          )}
          {status === "ready" && pins && (
            <PinLayer
              board={pins}
              apis={extras}
              box={containerRef}
              barMs={intervalSpec(interval)?.ms ?? 0}
            />
          )}
          {/* Zoom sits on the chart and only shows while the mouse is over it, so
              the bar above stays short. */}
          {status === "ready" && (
            <div className="border-border bg-surface absolute bottom-10 left-1/2 z-[6] flex -translate-x-1/2 items-center gap-0.5 rounded-md border p-0.5 opacity-0 transition-opacity duration-150 group-hover/chart:opacity-100 focus-within:opacity-100">
              <ToolButton
                label="Zoom out (Ctrl+↓)"
                onClick={() => {
                  learnShortcut("zoom");
                  zoom(1.5);
                }}
              >
                <ZoomOut className="size-4" />
              </ToolButton>
              <ToolButton
                label="Zoom in (Ctrl+↑)"
                onClick={() => {
                  learnShortcut("zoom");
                  zoom(1 / 1.5);
                }}
              >
                <ZoomIn className="size-4" />
              </ToolButton>
              <ToolButton
                label="Reset view (Alt+R)"
                onClick={() => {
                  learnShortcut("reset");
                  resetView();
                }}
              >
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
              // Hunt keeps your own moments, and an example's candles never happened.
              canRemember={menu.time !== null && !drawingsFor}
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
          {typedInterval !== null && (
            <IntervalBox
              initial={typedInterval}
              forex={isForex(symbol)}
              allowCustom={!backtestMode}
              onPick={onIntervalChange}
              onClose={() => setTypedInterval(null)}
            />
          )}
          {dateOpen && <GoToDate onGo={goToDate} onClose={() => setDateOpen(false)} />}
          {helpOpen && <ShortcutsHelp onClose={() => setHelpOpen(false)} />}
          <DrawingLayer
            getApis={getApis}
            ready={status === "ready"}
            symbol={symbol}
            drawingsFor={drawingsFor}
            tool={ownTool}
            onToolChange={setDrawTool}
            magnet={magnet}
            // While one of Vela's tools is in hand (text, lines...), our drawings let
            // the click through: text can go straight on top of a zone.
            // So is the click that places a pin.
            locked={drawLocked || ownTool !== drawTool || isPlacingPin}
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
            velaAt={velaAt}
          />

          {/* Bar replay, "select bar": a scissors line follows the mouse and the
              candles after it are blurred, like TradingView. Click to cut there. */}
          {replay?.phase === "select" && (
            <div
              className="absolute inset-0 z-20"
              style={{ cursor: "none" }}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const axis = chartRef.current?.axisWidth() ?? 0;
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
                onClick={() => {
                  learnShortcut("sell");
                  onQuickTrade("sell");
                }}
                title="Sell at market (opens the order panel). Shift+S"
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
                onClick={() => {
                  learnShortcut("buy");
                  onQuickTrade("buy");
                }}
                title="Buy at market (opens the order panel). Shift+B"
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
              symbol={drawn}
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

          {/* About live prices; past candles don't move anyway. */}
          {forexClosed && !backtestMode && (
            <div className="border-border bg-surface/95 text-muted absolute top-9 left-2 z-[5] max-w-xs rounded-lg border px-3 py-2 text-[11.5px] leading-snug shadow-sm">
              <b className="text-foreground">The forex market is closed for the weekend.</b> Prices
              stand still until it opens again on Sunday at 22:00 UTC.
            </div>
          )}

          {/* Saved candles on screen: say so quietly while fresh ones arrive. */}
          {/* Small charts in a layout don't repeat it: the selected chart says it once. */}
          {status === "ready" && !backtestMode && !compact && savedCandles && (
            <div
              role="status"
              className="border-border bg-surface/95 text-muted absolute bottom-9 left-1/2 z-[6] flex w-max max-w-[90%] -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px]"
            >
              {savedCandles === "stale" ? (
                <>
                  <WifiOff className="size-3.5 shrink-0" />
                  <span>Showing saved candles, they may be out of date.</span>
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="text-foreground shrink-0 font-semibold underline underline-offset-2"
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
                <ChartLoader name={displayName} quiet={compact} />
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
                    shown: Math.min(r.shown + 1, r.candles.length),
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
                  ? new Date(replayBar.time * 1000).toLocaleString(undefined, {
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
      {!backtestMode && !dense && (
        <ChartClock
          interval={interval}
          scale={<ScaleButtons scale={priceScale} onFlip={flipScale} />}
          ranges={
            <div
              role="group"
              aria-label="Date range"
              className="flex flex-wrap items-center gap-x-0.5 gap-y-2 pt-0.5"
            >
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
  /** An exit's exact price: the mark sits on it, not above the candle. */
  price?: number;
};

/** Levels you can drop onto the chart with a click. */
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
  // Demonstration: a soft amber ring around the pointer, easy to follow on a shared screen.
  demo: `url("data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><circle cx="14" cy="14" r="11" fill="rgba(255,163,26,0.18)" stroke="#ffa31a" stroke-width="2"/><circle cx="14" cy="14" r="2" fill="#131722"/></svg>',
  )}") 14 14, auto`,
};

type Replay = {
  /** symbol|interval the replay belongs to. */
  key: string;
  /** Every candle as it was when the replay started. */
  candles: Candle[];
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

  // Chips that don't fit drop to a second, hidden line: never half a chip. When
  // that hides the timeframe in use, it shows again beside the menu.
  const chips = useRef<HTMLDivElement>(null);
  const [tucked, setTucked] = useState(false);
  const pinned = favorites.includes(interval);
  useEffect(() => {
    const el = chips.current;
    if (!el) return;
    const look = () => {
      const on = el.querySelector<HTMLElement>("[aria-pressed=true]");
      setTucked(!!on && on.offsetTop >= on.offsetHeight);
    };
    const seen = new ResizeObserver(look);
    seen.observe(el);
    return () => seen.disconnect();
  }, [interval, pinned]);

  return (
    <div role="group" aria-label="Chart timeframe" className="flex min-w-min items-center gap-0.5">
      <div ref={chips} className="relative flex h-7 min-w-0 flex-wrap gap-x-0.5 overflow-hidden">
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
      {(!pinned || tucked) && (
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

function showRange(chart: ChartApi, id: RangeId) {
  const r = RANGES.find((x) => x.id === id)!;
  const ts = chart.timeScale();
  if (id === "All") return ts.fitContent();
  const to = Math.floor(Date.now() / 1000);
  const from =
    id === "YTD" ? Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000 : to - (r.seconds ?? DAY);
  try {
    ts.setVisibleRange({ from, to });
  } catch {
    ts.fitContent(); // not enough history for that span: show all we have
  }
}

/** "%  log  inv" at the bottom right, like TradingView: the same switches as Alt+P, Alt+L, Alt+I. */
const SCALE_BUTTONS: { which: keyof PriceScale; text: string; title: string }[] = [
  {
    which: "percent",
    text: "%",
    title: "Percent scale: moves as % from the first candle on screen (Alt+P)",
  },
  {
    which: "log",
    text: "log",
    title: "Logarithmic scale: equal % moves look the same size (Alt+L)",
  },
  {
    which: "invert",
    text: "inv",
    title: "Inverted scale: the chart upside down, to check your bias (Alt+I)",
  },
];
function ScaleButtons({
  scale,
  onFlip,
}: {
  scale: PriceScale;
  onFlip: (which: keyof PriceScale) => void;
}) {
  return (
    <span role="group" aria-label="Price scale" className="flex items-center gap-0.5">
      {SCALE_BUTTONS.map((b) => (
        <button
          key={b.which}
          type="button"
          title={b.title}
          aria-pressed={scale[b.which]}
          onClick={() => onFlip(b.which)}
          className={cn(
            "rounded px-1.5 py-0.5 font-medium transition-colors",
            scale[b.which] ? "text-brand-ink bg-brand/10" : "hover:text-foreground",
          )}
        >
          {b.text}
        </button>
      ))}
    </span>
  );
}

function ChartClock({
  interval,
  ranges,
  scale,
}: {
  interval: TradeInterval;
  ranges?: React.ReactNode;
  scale?: React.ReactNode;
}) {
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
    <div className="border-border text-muted tabular @container shrink-0 border-t px-3 text-[10.5px]">
      <div className="flex h-7 items-center justify-end gap-4 whitespace-nowrap">
        <div className="mr-auto h-6 min-w-0 overflow-hidden">{ranges}</div>
        {countdown && (
          <span title="Time until the current candle closes">
            <span className="@max-[36rem]:hidden">Candle closes in </span>
            <span className="text-foreground font-medium">{countdown}</span>
          </span>
        )}
        <span title="Chart times are in UTC" className="@max-[28rem]:hidden">
          {now !== null ? new Date(now).toISOString().slice(11, 19) : "--:--:--"} UTC
        </span>
        {scale}
      </div>
    </div>
  );
}

/** Render `node` into `slot` when given (multi-chart tools column or top bar), else in place. */
function portalTo(slot: HTMLElement | null | undefined, node: React.ReactNode) {
  return slot ? createPortal(node, slot) : node;
}
