/**
 * Jaguar's chart: Vela, answering the calls in chart-api.ts.
 *
 * trade-chart.tsx, the drawing layer and the indicators work through that small
 * set of calls (candles, price to pixel maths, order lines, markers, zoom), so
 * only this file and its neighbours know the charting library.
 *
 * Candles come one of two ways:
 *   live    Vela asks for them itself, from Jaguar's sources (jaguar-provider.ts)
 *   given   the page hands them over (setBars, addBar): backtests, Hunt and the
 *           journal, where the chart may only know what had happened by then
 */
import { formatQuote } from "@/lib/format";
import type { IndicatorHandle, Vela, VelaOptions } from "@luxalgo/vela";
import { fetchKlines } from "@/features/market/candles-client";
import type { VelaBar } from "./bars";
import type {
  BackdropDraw,
  Candle,
  CandleLook,
  CandleSeries,
  ChartApi,
  LineLook,
  Marker,
  PriceLine,
  PriceLook,
  StudyLook,
  StudyPoint,
  TimeScale,
  VolumeSeries,
} from "./chart-api";
import {
  BELOW_LAYER,
  FRAME_ATTR,
  FRAME_LAYER,
  onBelowFrame,
  onChartFrame,
  type ChartFrame,
} from "./frame-layer";
import { GivenBars } from "./given-bars";
import { createJaguarProvider } from "./jaguar-provider";
import { freshOrSaved, type Freshness } from "./saved-candles";
import { pickMarket } from "./pick-market";
import { HISTORY, historyFor, loadOlderOnScroll } from "./older-history";
import { paintOverlay, prepareCanvas, type OverlayLine } from "./overlay";
import {
  drawStudies,
  FEED,
  feedIndicator,
  setFeed,
  setStudySource,
  STUDIES,
  studiesIndicator,
  type StudyLine,
} from "./studies";
import type { VelaDoc } from "./vela-drawings";
import { changedInputs, type VelaStudy } from "./vela-indicators";
import { jaguarTheme } from "./vela-theme";

export type VelaDrawingTools = {
  /** Show exactly these drawings. */
  show: (docs: VelaDoc[]) => void;
  /** Pick up a tool (Vela's name for it), the eraser, or nothing. */
  arm: (tool: string | null) => void;
  set: (o: { magnet: boolean; keep: boolean; locked: boolean }) => void;
  select: (id: string | null) => void;
  /** The drawing under a spot on the chart, in pixels. */
  at: (x: number, y: number) => string | null;
  listen: (on: {
    /** `held`: the ids Vela had on the chart just before, so a drawing it can't read is never lost. */
    changed: (docs: VelaDoc[], held: ReadonlySet<string>) => void;
    /** The tool was put down: after one drawing, or with a right-click. */
    disarmed: () => void;
    selected: (id: string | null) => void;
  }) => void;
};

export type VelaEngine = {
  chart: ChartApi;
  candles: CandleSeries;
  volume: VolumeSeries;
  setMarkers: (list: Marker[]) => void;
  /** Show a market; resolves true once its candles are on the chart. */
  /** `bars`: load at least this many candles (more history, e.g. to keep the same time on screen). */
  load: (symbol: string, interval: string, bars?: number) => Promise<boolean>;
  /** Why the last load failed, when the source said so. */
  problem: () => string | null;
  /** Slow connection: the chart shows saved candles, and this says how the fresh ones are doing. */
  onFreshness: (fn: ((state: Freshness) => void) | null) => void;
  /** Load the same market again (the fresh candles have arrived), with at least `bars` of history. */
  reload: (bars?: number) => Promise<boolean>;
  /** Given candles: show exactly these; resolves true once they are drawn. */
  setBars: (bars: readonly VelaBar[], interval: string) => Promise<boolean>;
  /** Given candles: the next one, or the newest again with its latest prices. */
  addBar: (bar: VelaBar) => void;
  setVolumeColors: (up: string, down: string) => void;
  /** The chart's background: a colour, or null for Jaguar's own (follows light and dark). */
  setBackground: (color: string | null) => void;
  /** Bar replay: hide everything after this time (ms). */
  replayTo: (time: number) => Promise<void>;
  replayStep: () => void;
  replayStop: () => void;
  /** Put exactly these Vela indicators on the chart. */
  setIndicators: (list: VelaStudy[]) => void;
  /** Vela's own settings window for one of them (by our id). */
  openIndicator: (id: string) => void;
  /** The list changed on the chart itself: its eye, its x or its settings window. */
  onIndicators: (fn: ((list: VelaStudy[]) => void) | null) => void;
  /** Vela's drawing tools, worked from our tool column. */
  drawings: VelaDrawingTools;
  /** A picture of the chart with its order lines and markers. */
  picture: () => Promise<HTMLCanvasElement | null>;
  destroy: () => void;
};

const ERASER = "eraser";

let nextId = 1;

/** Is a "#rrggbb" colour dark (so lines and text on it should be light)? */
function isDarkColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  // Perceived brightness (ITU-R BT.601), 0-255.
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

export async function createVelaEngine(
  el: HTMLElement,
  market: { symbol: string; interval: string },
  /** `given`: the page hands over the candles. `small`: a light chart, several fit on a page. */
  { given: isGiven = false, small = false }: { given?: boolean; small?: boolean } = {},
): Promise<VelaEngine> {
  const [vela, plugin] = await Promise.all([
    import("@luxalgo/vela"),
    import("@luxalgo/vela/plugin"),
  ]);
  plugin.registerRendererLayer(FRAME_LAYER);
  plugin.registerRendererLayer(BELOW_LAYER);
  plugin.registerNativeIndicator(studiesIndicator);
  plugin.registerNativeIndicator(feedIndicator);

  const id = `chart-${nextId++}`;
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;inset:0";
  const over = document.createElement("canvas");
  over.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  el.setAttribute(FRAME_ATTR, "");
  el.append(host, over);

  // ---- The real candles, as Vela holds them (up to the cursor in a replay) ----
  let raw: readonly VelaBar[] = [];

  let frame: ChartFrame | null = null;
  const size = () => ({ w: el.clientWidth, h: el.clientHeight });

  const theme = () => jaguarTheme(vela.createTheme, el);
  const given = isGiven ? new GivenBars(market.symbol) : null;
  const options: VelaOptions = {
    symbol: market.symbol,
    timeframe: market.interval,
    bars: HISTORY,
    live: true,
    volume: false,
    drawings: false,
    theme: theme(),
    animations: { intro: false },
    // Prices with thousands commas (47,300.00), like the order panel and like
    // TradingView. Percent and indexed scales keep Vela's own wording.
    formatters: {
      price: (value, ctx) =>
        ctx.mode === "price" ? formatQuote(value, ctx.decimals) : ctx.fallback(),
    },
    // Browsers allow only a few graphics-card canvases at once.
    ...(small ? { nativeBackend: "canvas2d" as const } : {}),
  };
  const c: Vela = new vela.Vela(host, options, given ? { dataFeed: given.feed } : {});
  c.renderer.set({
    timezone: "UTC", // like the clock under the chart
    indicatorNameLabels: false, // names are in the list at the top left
    countdown: false, // the bar under the chart has one
    keyboard: false, // Jaguar's own shortcuts
    historyChords: false,
  });

  c.renderer.setSymbolPicker(pickMarket);

  const css = (name: string) => getComputedStyle(el).getPropertyValue(name).trim();
  const colors = () => ({
    surface: css("--color-surface"),
    foreground: css("--color-foreground"),
    brand: css("--color-brand"),
    font: getComputedStyle(el).fontFamily,
  });
  let palette = colors();

  // ---- What the callers see as the candle data ----
  let dataCache: { key: string; rows: Candle[] } = { key: "", rows: [] };
  const toCandle = (b: VelaBar): Candle => ({
    time: b.time / 1000,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
  });
  const data = (): Candle[] => {
    const bars = raw;
    const last = bars[bars.length - 1];
    if (!last) return [];
    const start = `${marketKey}|${bars.length}|${bars[0].time}`;
    const key = `${start}|${last.time}|${last.high}|${last.low}|${last.close}`;
    if (dataCache.key === key) return dataCache.rows;
    // A live tick only changes the newest candle.
    const rows = dataCache.key.startsWith(start + "|")
      ? [...dataCache.rows.slice(0, -1), toCandle(last)]
      : bars.map(toCandle);
    dataCache = { key, rows };
    return rows;
  };

  // ---- Who wants to know about changes ----
  const onRange = new Set<() => void>();
  const onData = new Set<() => void>();

  // ---- Overlay: order lines and markers ----
  const lines = new Set<OverlayLine>();
  let markers: Marker[] = [];
  const highLow = (t: number) => {
    const rows = data();
    let lo = 0;
    let hi = rows.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].time === t) return rows[mid];
      if (rows[mid].time < t) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  };
  const paint = () => {
    if (!frame) return;
    const last = data().at(-1)?.close;
    paintOverlay(over, size(), frame, lines, markers, highLow, palette, last);
  };
  let repaint = 0;
  const schedule = () => {
    if (repaint) return;
    repaint = requestAnimationFrame(() => {
      repaint = 0;
      paint();
    });
  };

  // ---- Behind the candles: volume bars and shaded hours ----
  let volumeShown = false;
  let volumeUp = "";
  let volumeDown = "";
  const backdrops: BackdropDraw[] = [];
  const offBelow = onBelowFrame(el, (f, canvas) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const g = prepareCanvas(canvas, w, h);
    if (!g) return;
    const ratio = window.devicePixelRatio || 1;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const draw of backdrops) draw(g, ratio);
    g.restore();
    if (!volumeShown) return;
    const bars = raw;
    const from = Math.max(0, Math.floor(f.xToLogical(f.left)));
    const to = Math.min(bars.length - 1, Math.ceil(f.xToLogical(f.left + f.width)));
    let most = 0;
    for (let i = from; i <= to; i++) most = Math.max(most, bars[i].volume ?? 0);
    if (!most) return;
    const room = f.height * 0.18;
    const width = Math.max(1, f.spacing * 0.8);
    for (let i = from; i <= to; i++) {
      const b = bars[i];
      const bh = ((b.volume ?? 0) / most) * room;
      g.fillStyle = b.close >= b.open ? volumeUp : volumeDown;
      g.fillRect(f.logicalToX(i) - f.left - width / 2, f.top + f.height - bh, width, bh);
    }
  });

  let frameKey = "";
  let rangeFrame = 0;
  const offFrame = onChartFrame(el, (f) => {
    frame = f;
    paint();
    if (f.key === frameKey) return;
    frameKey = f.key;
    // After the paint, not inside it: listeners set React state.
    if (!rangeFrame)
      rangeFrame = requestAnimationFrame(() => {
        rangeFrame = 0;
        onRange.forEach((l) => l());
      });
  });

  // ---- Waiting for a market's candles ----
  let marketKey = `${market.symbol}|${market.interval}`;
  let settle: ((ok: boolean) => void) | null = null;
  let loaded: { key: string; ok: boolean } | null = null;
  const finish = () => {
    // Vela says it is done just before or just after the candles reach us.
    if (!loaded || (loaded.ok && !raw.length)) return;
    settle?.(loaded.ok);
    settle = null;
  };
  setFeed(id, (bars) => {
    // Vela changes its list in place, so keep our own.
    raw = [...bars] as VelaBar[];
    onData.forEach((f) => f());
    finish();
  });
  const offs = [
    c.on("load:start", () => {
      raw = [];
      loaded = null;
    }),
    c.on("load:end", ({ bars }) => {
      loaded = { key: marketKey, ok: bars > 0 };
      finish();
    }),
  ];
  let problem: string | null = null;
  let onFreshness: ((state: Freshness) => void) | null = null;
  /** The last word on it: a source can fail before the page is listening. */
  let freshness: { key: string; state: Freshness } | null = null;
  if (!given) {
    offs.push(loadOlderOnScroll(c));
    const load: typeof fetchKlines = (...args) =>
      fetchKlines<never>(...args).catch((error: Error) => {
        problem = error.message;
        throw error;
      });
    const newest = freshOrSaved((key, state) => {
      freshness = { key, state };
      if (key === marketKey) onFreshness?.(state);
    }, localStorage);
    c.data.registerProvider("jaguar", createJaguarProvider(load, newest));
  }
  c.addNativeIndicator(FEED, { inputs: { key: id } });

  // ---- Indicators: one carrier per pane ----
  type Study = StudyLine & { pane: number };
  let studies: Study[] = [];
  const carriers = new Map<number, IndicatorHandle>();
  let studyFrame = 0;
  const syncStudies = () => {
    if (studyFrame) return;
    studyFrame = requestAnimationFrame(() => {
      studyFrame = 0;
      const panes = new Set(studies.map((s) => s.pane));
      c.renderer.set("indicatorNameLabels", studies.length > 0); // ours have no list entry
      for (const [pane, handle] of carriers)
        if (!panes.has(pane)) {
          handle.remove();
          carriers.delete(pane);
          setStudySource(`${id}:${pane}`, null);
        }
      for (const pane of [...panes].sort((a, b) => a - b)) {
        const key = `${id}:${pane}`;
        setStudySource(key, () => studies.filter((s) => s.pane === pane));
        if (carriers.has(pane)) drawStudies(key);
        else {
          const handle = c.addNativeIndicator(STUDIES, { inputs: { key } });
          if (handle) carriers.set(pane, handle);
        }
      }
    });
  };

  // ---- Vela's own indicators: the saved list, kept the same on the chart ----
  const ownStudies = new Map<string, { type: string; handle: IndicatorHandle }>();
  let ownSyncing = false;
  let ownChanged: ((list: VelaStudy[]) => void) | null = null;
  /** Saved indicators this version of Vela couldn't start: kept, never dropped. */
  let unread: VelaStudy[] = [];
  const ownList = (): VelaStudy[] => [
    ...[...ownStudies].map(([key, { type, handle }]) => ({
      id: key,
      type,
      inputs: changedInputs(handle.inputs, handle.inputValues()),
      ...(handle.visible ? {} : { hidden: true }),
    })),
    ...unread,
  ];
  const setIndicators = (list: VelaStudy[]) => {
    ownSyncing = true;
    const wanted = new Map(list.map((s) => [s.id, s]));
    for (const [key, { handle }] of ownStudies)
      if (!wanted.has(key)) {
        ownStudies.delete(key);
        handle.remove();
      }
    unread = [];
    const apply = (s: VelaStudy) => {
      const there = ownStudies.get(s.id);
      const handle = there?.handle ?? c.addNativeIndicator(s.type, { inputs: s.inputs });
      if (!there) ownStudies.set(s.id, { type: s.type, handle });
      else {
        // Back to the defaults, plus what was changed: only touch what differs.
        const now = handle.inputValues();
        const next: typeof now = {};
        for (const { key, defval } of handle.inputs) {
          const v = s.inputs[key] ?? defval;
          if (now[key] !== v) next[key] = v;
        }
        if (Object.keys(next).length) handle.setInputs(next);
      }
      if (handle.visible !== !s.hidden) handle.setVisible(!s.hidden);
    };
    for (const s of list) {
      try {
        apply(s);
      } catch (error) {
        console.error(`[chart] indicator ${s.type} didn't start:`, error);
        unread.push(s);
      }
    }
    ownSyncing = false;
  };
  const ownEvent = ({ id: handleId }: { id: string }, gone = false) => {
    if (ownSyncing) return;
    const entry = [...ownStudies].find(([, s]) => s.handle.id === handleId);
    if (!entry) return;
    if (gone) ownStudies.delete(entry[0]);
    ownChanged?.(ownList());
  };
  offs.push(
    c.on("indicator:inputs", (e) => ownEvent(e)),
    c.on("indicator:visibility", (e) => ownEvent(e)),
    c.on("indicator:removed", (e) => ownEvent(e, true)),
  );

  // ---- Vela's drawing tools: our icons pick them up, our list saves what they make ----
  let heard: Parameters<VelaDrawingTools["listen"]>[0] | null = null;
  let showing = false;
  let held: ReadonlySet<string> = new Set();
  let armed: string | null = null;
  let drawLocked = false;
  const drawn = () => {
    if (showing) return;
    const docs = c.drawings.all() as unknown as VelaDoc[];
    const before = held;
    held = new Set(docs.map((d) => d.id));
    heard?.changed(docs, before);
  };
  const reach = () => c.renderer.set("drawingsInteractive", !drawLocked || armed !== null);
  const putDown = () => {
    if (!armed || showing) return;
    armed = null;
    reach();
    heard?.disarmed();
  };
  c.drawings.setClearOnSymbolChange(false); // the page swaps them with the market
  offs.push(
    c.on("drawing:created", drawn),
    c.on("drawing:edited", drawn),
    c.on("drawing:removed", drawn),
    c.on("drawing:tool", ({ type }) => {
      if (type === null && armed !== ERASER) putDown();
    }),
    c.on("drawing:mode", ({ mode }) => {
      if (mode === null && armed === ERASER) putDown();
    }),
    c.on("drawing:selected", ({ id: picked }) => {
      if (!showing) heard?.selected(picked);
    }),
  );
  const drawings: VelaDrawingTools = {
    show(docs) {
      showing = true;
      try {
        c.drawings.fromJSON({ version: 1, drawings: docs });
      } catch (error) {
        console.error("[chart] saved drawings couldn't be shown:", error);
      }
      held = new Set(c.drawings.all().map((d) => d.id));
      showing = false;
    },
    arm(tool) {
      if (tool === armed) return;
      const was = armed;
      armed = null; // so the events this causes aren't read as the tool being put down
      if (was === ERASER) c.drawings.setMode(null);
      else if (was) c.drawings.setTool(null);
      if (tool === ERASER) c.drawings.setMode("eraser");
      else if (tool) c.drawings.setTool(tool);
      armed = tool;
      reach();
    },
    set({ magnet, keep, locked }) {
      c.drawings.setSnapMode(magnet ? "strong" : "off");
      c.drawings.setStayMode(keep);
      drawLocked = locked;
      reach();
    },
    select: (picked) => c.drawings.select(picked ? [picked] : null),
    at: (x, y) => c.drawings.at(x, y)?.id ?? null,
    listen: (on) => void (heard = on),
  };

  // ---- Order lines, drawn by us on the price pane ----
  const ours = new Map<PriceLine, OverlayLine>();
  const createPriceLine = (o: LineLook): PriceLine => {
    const line: OverlayLine = {
      price: o.price,
      title: o.title ?? "",
      color: o.color ?? "#000000",
      width: o.lineWidth ?? 1,
      dashed: !!o.dashed,
      tag: o.tag !== false,
    };
    const handle: PriceLine = {
      options: () => ({ price: line.price, title: line.title }),
      applyOptions(n) {
        if (n.price !== undefined) line.price = n.price;
        if (n.title !== undefined) line.title = n.title;
        schedule();
      },
    };
    ours.set(handle, line);
    lines.add(line);
    schedule();
    return handle;
  };

  let studyCount = 0;
  const addStudy = (look: StudyLook, pane: number) => {
    const s: Study = { ...look, id: `${id}-study-${studyCount++}`, pane, data: [] };
    studies.push(s);
    return {
      setData(points: StudyPoint[]) {
        s.data = points;
        syncStudies();
      },
      remove() {
        studies = studies.filter((x) => x !== s);
        syncStudies();
      },
    };
  };

  /** The candles' colours, in Vela's words (it has no use for a missing one). */
  const setColors = (look: CandleLook) => {
    const { borderVisible, ...colors } = look;
    const given = Object.entries(colors).filter(([k, v]) => v && k.endsWith("Color"));
    c.renderer.applyConfig({
      candles: { ...Object.fromEntries(given), borderVisible },
    } as never);
  };
  const setPriceLook = (look: PriceLook) => {
    if (look.style === "line")
      c.renderer.applyConfig({ line: { color: look.color, width: 2 } } as never);
    else if (look.style === "area") {
      const { lineColor, topColor, bottomColor } = look;
      c.renderer.applyConfig({ area: { lineColor, topColor, bottomColor, width: 2 } } as never);
    } else if (look.style === "bars") {
      const { upColor, downColor } = look;
      c.renderer.applyConfig({ bars: { upColor, downColor } } as never);
    } else if (look.style === "heikinashi") setColors(look);
    c.renderer.set("priceStyle", look.style);
  };

  // The current price's label and line: whatever Vela starts with is what "on" means.
  const lastPriceDefaults = {
    priceLabel: c.renderer.get("priceLabel"),
    currentPriceLine: c.renderer.get("currentPriceLine"),
  };
  const showLastPrice = (on: boolean) =>
    c.renderer.set(on ? lastPriceDefaults : { priceLabel: false, currentPriceLine: false });

  // Vela's own price-scale switches; our drawings and lines follow, since they
  // turn prices into pixels through Vela's frame (frame-layer.ts).
  const setPriceScale = (s: { log: boolean; percent: boolean; invert: boolean }) => {
    c.renderer.applyConfig({
      priceScale: { log: s.log, invert: s.invert, mode: s.percent ? "percent" : "price" },
    } as never);
    schedule();
  };

  const main: CandleSeries = {
    data,
    setColors,
    priceToCoordinate: (p) => {
      const y = frame?.yOf(p);
      return y === undefined || !Number.isFinite(y) ? null : y;
    },
    coordinateToPrice: (y) => {
      const p = frame?.priceAt(y);
      return p === undefined || !Number.isFinite(p) ? null : p;
    },
    createPriceLine,
    removePriceLine: (handle) => {
      const line = ours.get(handle);
      if (line) lines.delete(line);
      ours.delete(handle);
      schedule();
    },
    subscribeDataChanged: (f) => onData.add(f),
    unsubscribeDataChanged: (f) => onData.delete(f),
    drawBehind: (draw) => {
      backdrops.push(draw);
      return refresh;
    },
  };
  const volume: VolumeSeries = {
    data: () => raw.map((b) => ({ time: b.time / 1000, value: b.volume ?? 0 })),
    show: (on) => {
      volumeShown = on;
      refresh();
    },
  };

  /** Makes Vela paint again, so the canvas behind the candles is redrawn. */
  function refresh() {
    c.resize();
  }

  const interval = () => {
    return raw.length > 1 ? raw[raw.length - 1].time - raw[raw.length - 2].time : 60_000;
  };
  /** Candle number to time, past both ends too. */
  const timeAt = (l: number) => {
    const bars = raw;
    if (!bars.length) return 0;
    const end = bars.length - 1;
    if (l <= 0) return bars[0].time + l * interval();
    if (l >= end) return bars[end].time + (l - end) * interval();
    return bars[Math.round(l)].time;
  };
  const timeScale: TimeScale = {
    getVisibleLogicalRange: () =>
      frame
        ? { from: frame.xToLogical(frame.left), to: frame.xToLogical(frame.left + frame.width) }
        : null,
    setVisibleLogicalRange: (r) => {
      c.setVisibleRange({ from: Math.max(timeAt(0), timeAt(r.from)), to: timeAt(r.to) });
    },
    setVisibleRange: (r) => {
      c.setVisibleRange({ from: r.from * 1000, to: r.to * 1000 });
    },
    fitContent: () => {
      if (raw.length) c.setVisibleRange({ from: timeAt(0), to: timeAt(raw.length + 2) });
    },
    coordinateToLogical: (x) => frame?.xToLogical(x) ?? null,
    logicalToCoordinate: (l) => frame?.logicalToX(l) ?? null,
    coordinateToTime: (x) => {
      const bars = raw;
      const i = frame ? Math.round(frame.xToLogical(x)) : -1;
      return bars[i] ? bars[i].time / 1000 : null;
    },
    spacing: () => frame?.spacing ?? 6,
    width: () => frame?.width ?? 0,
    height: () => {
      const canvas = host.querySelector("canvas");
      return frame && canvas ? Math.max(0, size().h - frame.top - frame.height) : 0;
    },
    subscribeVisibleLogicalRangeChange: (f) => onRange.add(f),
    unsubscribeVisibleLogicalRangeChange: (f) => onRange.delete(f),
  };
  const crosshair = new Map<unknown, () => void>();
  const clicks = new Map<unknown, () => void>();

  const chart: ChartApi = {
    timeScale: () => timeScale,
    axisWidth: () => (frame ? Math.max(0, size().w - frame.left - frame.width) : 0),
    autoScale: () => void c.renderer.set("autoScale", true),
    showCrosshair: (on) =>
      void c.renderer.set("crosshairOverride", on ? null : { vertical: false, horizontal: false }),
    setPriceLook,
    showLastPrice,
    setPriceScale,
    addStudy,
    subscribeCrosshairMove: (f) =>
      crosshair.set(
        f,
        c.renderer.onCrosshairMove(() => f()),
      ),
    unsubscribeCrosshairMove: (f) => {
      crosshair.get(f)?.();
      crosshair.delete(f);
    },
    subscribeClick: (f) =>
      clicks.set(
        f,
        c.renderer.onClick(() => f()),
      ),
    unsubscribeClick: (f) => {
      clicks.get(f)?.();
      clicks.delete(f);
    },
  };

  // ---- Light and dark ----
  /** A background you chose for the chart (candle-style menu); null = Jaguar's own. */
  let background: string | null = null;
  const dress = () => {
    palette = colors();
    c.setTheme(theme());
    // Grid lines a shade off the background: Jaguar's own, or the one you chose.
    const base = background ?? palette.surface;
    const ink = background ? (isDarkColor(background) ? "#ffffff" : "#000000") : palette.foreground;
    const line = `color-mix(in srgb, ${ink} ${background ? 8 : 5}%, ${base})`;
    const grid = mixed(line) ?? base;
    c.renderer.applyConfig({
      // Smaller price and time labels: a narrower price scale, more room for the candles.
      layout: background
        ? // Your own background: Vela picks text that reads on it (no fixed text colour).
          { background, fontSize: 10 }
        : { background: palette.surface, textColor: css("--color-muted"), fontSize: 10 },
      grid: {
        vertLines: { visible: true, color: grid },
        horzLines: { visible: true, color: grid },
      },
      priceScale: { borderColor: base },
      panes: { separatorColor: css("--color-border") },
      margins: { top: 18, bottom: 10 }, // room above for the SELL and BUY buttons
    } as never);
    schedule();
  };
  dress();
  const watch = new MutationObserver(dress);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const resize = new ResizeObserver(() => {
    c.resize();
    schedule();
  });
  resize.observe(el);

  // Replay calls wait for each other: a start may still be loading when the next step comes.
  let replayWork: Promise<unknown> = Promise.resolve();

  return {
    chart,
    candles: main,
    volume,
    setMarkers: (list) => {
      markers = list;
      schedule();
    },
    problem: () => problem,
    load(symbol, timeframe, bars) {
      const key = `${symbol}|${timeframe}`;
      problem = null;
      settle?.(false); // a newer request replaces one still waiting
      settle = null;
      if (loaded?.key === key && (raw.length || !loaded.ok)) return Promise.resolve(loaded.ok);
      const done = new Promise<boolean>((resolve) => (settle = resolve));
      if (key !== marketKey) {
        marketKey = key;
        loaded = null;
        freshness = null;
        void c.setMarket({ symbol, timeframe, bars: historyFor(bars) });
      }
      return done;
    },
    onFreshness(fn) {
      onFreshness = fn;
      if (fn && freshness?.key === marketKey) fn(freshness.state);
    },
    reload(bars) {
      const [symbol, timeframe] = marketKey.split("|");
      freshness = null;
      settle?.(false);
      const done = new Promise<boolean>((resolve) => (settle = resolve));
      loaded = null;
      void c.setMarket({ symbol, timeframe, bars: historyFor(bars), force: true });
      return done;
    },
    setBars(bars, timeframe) {
      if (!given) return Promise.resolve(false);
      settle?.(false);
      const done = new Promise<boolean>((resolve) => (settle = resolve));
      marketKey = `${market.symbol}|${timeframe}`;
      loaded = null;
      raw = [];
      given.set(bars);
      void c.setMarket({ timeframe, bars: bars.length, force: true });
      return done;
    },
    addBar: (bar) => given?.add(bar),
    setVolumeColors(up, down) {
      volumeUp = up;
      volumeDown = down;
      refresh();
    },
    setBackground(color) {
      if (color === background) return;
      background = color;
      dress();
    },
    replayTo(time) {
      const work = replayWork.then(() => c.replay.start({ from: time })).catch(() => {});
      replayWork = work;
      return work;
    },
    replayStep() {
      replayWork = replayWork.then(() => void c.replay.step()).catch(() => {});
    },
    replayStop() {
      replayWork = replayWork
        .then(() => {
          if (c.replay.state.active) c.replay.stop();
        })
        .catch(() => {});
    },
    drawings,
    setIndicators,
    openIndicator(key) {
      const s = ownStudies.get(key);
      if (s) c.renderer.openIndicatorSettings(s.handle.id);
    },
    onIndicators(fn) {
      ownChanged = fn;
    },
    async picture() {
      const url = c.renderer.screenshot();
      if (!url) return null;
      const img = new Image();
      img.src = url;
      await img.decode();
      const out = document.createElement("canvas");
      out.width = img.naturalWidth;
      out.height = img.naturalHeight;
      const g = out.getContext("2d");
      if (!g) return null;
      g.drawImage(img, 0, 0);
      paint();
      g.drawImage(over, 0, 0, out.width, out.height);
      return out;
    },
    destroy() {
      cancelAnimationFrame(repaint);
      cancelAnimationFrame(rangeFrame);
      cancelAnimationFrame(studyFrame);
      settle?.(false);
      for (const pane of carriers.keys()) setStudySource(`${id}:${pane}`, null);
      setFeed(id, null);
      offs.forEach((off) => off());
      offFrame();
      offBelow();
      watch.disconnect();
      resize.disconnect();
      c.destroy();
      host.remove();
      over.remove();
      onRange.clear();
      onData.clear();
    },
  };
}

/** A CSS colour worked out by the browser, as rgb() (Vela reads hex and rgb only). */
function mixed(color: string): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${gr}, ${b})`;
}
