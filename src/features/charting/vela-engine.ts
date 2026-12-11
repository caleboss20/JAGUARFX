/**
 * Vela behind the calls the Trade page's chart already makes.
 *
 * trade-chart.tsx, the drawing tools and the indicators talk to a chart through
 * a small part of lightweight-charts' API (candles, price to pixel maths, order
 * lines, markers, zoom). This file answers those same calls with a Vela chart,
 * so the toolbar, menus, saved drawings and order lines work unchanged on both
 * engines. It is a bridge for the move: once the old chart is gone, the callers
 * can talk to Vela directly and this file can go.
 *
 * Only what those callers use is here; anything else is missing on purpose.
 * Candles come from Jaguar's own sources (jaguar-provider.ts), which Vela asks
 * for itself: setData and update on the candles are never needed here.
 */
import type { IndicatorHandle, Vela } from "@luxalgo/vela";
import type { IChartApi, ISeriesApi, ISeriesMarkersPluginApi, Time } from "lightweight-charts";
import type { VelaBar } from "./bars";
import {
  BELOW_LAYER,
  FRAME_ATTR,
  FRAME_LAYER,
  onBelowFrame,
  onChartFrame,
  type ChartFrame,
} from "./frame-layer";
import { createJaguarProvider } from "./jaguar-provider";
import { pickMarket } from "./pick-market";
import { HISTORY, loadOlderOnScroll } from "./older-history";
import { paintOverlay, prepareCanvas, type OverlayLine, type OverlayMarker } from "./overlay";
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

type Candle = { time: number; open: number; high: number; low: number; close: number };
type Options = Record<string, unknown>;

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
    changed: (docs: VelaDoc[]) => void;
    /** The tool was put down: after one drawing, or with a right-click. */
    disarmed: () => void;
    selected: (id: string | null) => void;
  }) => void;
};

export type VelaEngine = {
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram">;
  markers: ISeriesMarkersPluginApi<Time>;
  /** Show a market; resolves true once its candles are on the chart. */
  load: (symbol: string, interval: string) => Promise<boolean>;
  setVolumeColors: (up: string, down: string) => void;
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

/** Chart type series (added without a pane number) -> Vela's own price styles. */
const PRICE_STYLES: Record<string, string> = {
  Candlestick: "heikinashi",
  Bar: "bars",
  Line: "line",
  Area: "area",
};
/** lightweight-charts' line styles: 0 solid, 1 dotted, 2 dashed. */
const DASH = ["solid", "dotted", "dashed"] as const;

const ERASER = "eraser";

let nextId = 1;

export async function createVelaEngine(
  el: HTMLElement,
  market: { symbol: string; interval: string },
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
  const c: Vela = new vela.Vela(host, {
    symbol: market.symbol,
    timeframe: market.interval,
    bars: HISTORY,
    live: true,
    volume: false,
    drawings: false,
    theme: theme(),
    animations: { intro: false },
  });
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
  const onRange = new Set<(r: unknown) => void>();
  const onData = new Set<(scope: "full" | "update") => void>();
  const changed = (scope: "full" | "update") => onData.forEach((f) => f(scope));

  // ---- Overlay: order lines and markers ----
  const lines = new Set<OverlayLine>();
  let markers: OverlayMarker[] = [];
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
  const primitives: { paneViews: () => { renderer: () => unknown }[] }[] = [];
  const offBelow = onBelowFrame(el, (f, canvas) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const g = prepareCanvas(canvas, w, h);
    if (!g) return;
    const ratio = window.devicePixelRatio || 1;
    // Shapes written for lightweight-charts work in device pixels.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const target = {
      useBitmapCoordinateSpace: (draw: (s: unknown) => void) =>
        draw({
          context: g,
          horizontalPixelRatio: ratio,
          verticalPixelRatio: ratio,
          bitmapSize: { width: canvas.width, height: canvas.height },
        }),
    };
    for (const p of primitives)
      for (const v of p.paneViews())
        (v.renderer() as { draw: (t: unknown) => void } | null)?.draw(target);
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
        onRange.forEach((l) => l(null));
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
    const tick = raw.length > 0 && bars.length - raw.length <= 1 && bars[0]?.time === raw[0].time;
    // Vela changes its list in place, so keep our own.
    raw = [...bars] as VelaBar[];
    changed(tick ? "update" : "full");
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
    loadOlderOnScroll(c),
  ];
  c.data.registerProvider("jaguar", createJaguarProvider());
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
  const ownList = (): VelaStudy[] =>
    [...ownStudies].map(([key, { type, handle }]) => ({
      id: key,
      type,
      inputs: changedInputs(handle.inputs, handle.inputValues()),
      ...(handle.visible ? {} : { hidden: true }),
    }));
  const setIndicators = (list: VelaStudy[]) => {
    ownSyncing = true;
    const wanted = new Map(list.map((s) => [s.id, s]));
    for (const [key, { handle }] of ownStudies)
      if (!wanted.has(key)) {
        ownStudies.delete(key);
        handle.remove();
      }
    for (const s of list) {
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
  let armed: string | null = null;
  let drawLocked = false;
  const drawn = () => {
    if (!showing) heard?.changed(c.drawings.all() as unknown as VelaDoc[]);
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
      c.drawings.fromJSON({ version: 1, drawings: docs });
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

  /** A price line: drawn by us on the price pane. */
  const priceLine = (o: Options) => {
    const line: OverlayLine = {
      price: Number(o.price),
      title: String(o.title ?? ""),
      color: String(o.color ?? "#000000"),
      width: Number(o.lineWidth ?? 1),
      dashed: Number(o.lineStyle ?? 0) !== 0,
      tag: o.axisLabelVisible !== false,
    };
    return {
      line,
      options: () => ({ price: line.price, title: line.title }),
      applyOptions(n: Options) {
        if (n.price !== undefined) line.price = Number(n.price);
        if (n.title !== undefined) line.title = String(n.title);
        schedule();
      },
    };
  };

  let studyCount = 0;
  const addStudy = (type: string, o: Options, pane: number) => {
    const kind =
      type === "Histogram"
        ? "columns"
        : o.lineVisible === false
          ? "circles"
          : Number(o.lineType ?? 0) === 1
            ? "step"
            : "line";
    const s: Study = {
      id: `${id}-study-${studyCount++}`,
      pane,
      kind,
      data: [],
      color: String(o.color ?? "#2962ff"),
      width: Number(o.lineWidth ?? 2),
      dash: DASH[Number(o.lineStyle ?? 0)] ?? "solid",
      title: String(o.title ?? ""),
      levels: [],
    };
    studies.push(s);
    return {
      study: s,
      setData(rows: StudyLine["data"]) {
        s.data = rows;
        syncStudies();
      },
      update(row: StudyLine["data"][number]) {
        const last = s.data.at(-1);
        if (last && row.time < last.time) throw new Error("older than the newest point");
        s.data = last?.time === row.time ? [...s.data.slice(0, -1), row] : [...s.data, row];
        syncStudies();
      },
      data: () => s.data,
      applyOptions: () => {},
      createPriceLine(l: Options) {
        s.levels.push({
          price: Number(l.price),
          title: String(l.title ?? ""),
          color: String(l.color ?? "#888888"),
        });
      },
    };
  };

  /** The candles' colours, in Vela's words. A see-through fill means another style is drawn. */
  const candleLook = (o: Options) => {
    if (o.lastValueVisible === false) return; // line, area...: that style has its own colours
    const pick = (k: string) => (typeof o[k] === "string" ? { [k]: o[k] } : {});
    c.renderer.applyConfig({
      candles: {
        ...pick("upColor"),
        ...pick("downColor"),
        ...pick("wickUpColor"),
        ...pick("wickDownColor"),
        ...pick("borderUpColor"),
        ...pick("borderDownColor"),
        borderVisible: o.borderVisible === true,
      },
    } as never);
  };

  const main = {
    data,
    setData: () => {},
    update: () => {},
    applyOptions: (o: Options) => ("upColor" in o ? candleLook(o) : undefined),
    priceToCoordinate: (p: number) => {
      const y = frame?.yOf(p);
      return y === undefined || !Number.isFinite(y) ? null : y;
    },
    coordinateToPrice: (y: number) => {
      const p = frame?.priceAt(y);
      return p === undefined || !Number.isFinite(p) ? null : p;
    },
    createPriceLine: (o: Options) => {
      const l = priceLine(o);
      lines.add(l.line);
      schedule();
      return l;
    },
    removePriceLine: (l: { line: OverlayLine }) => {
      lines.delete(l.line);
      schedule();
    },
    subscribeDataChanged: (f: (s: "full" | "update") => void) => onData.add(f),
    unsubscribeDataChanged: (f: (s: "full" | "update") => void) => onData.delete(f),
    attachPrimitive: (p: { attached: (x: unknown) => void } & (typeof primitives)[number]) => {
      primitives.push(p);
      p.attached({ chart: facade, series: main, requestUpdate: refresh });
    },
  };
  const volume = {
    data: () => raw.map((b) => ({ time: b.time / 1000, value: b.volume ?? 0, color: undefined })),
    setData: () => {},
    update: () => {},
    applyOptions: (o: Options) => {
      if (typeof o.visible !== "boolean") return;
      volumeShown = o.visible;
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
  const timeScale = {
    getVisibleLogicalRange: () =>
      frame
        ? { from: frame.xToLogical(frame.left), to: frame.xToLogical(frame.left + frame.width) }
        : null,
    setVisibleLogicalRange: (r: { from: number; to: number }) => {
      c.setVisibleRange({ from: Math.max(timeAt(0), timeAt(r.from)), to: timeAt(r.to) });
    },
    setVisibleRange: (r: { from: number; to: number }) => {
      c.setVisibleRange({ from: r.from * 1000, to: r.to * 1000 });
    },
    fitContent: () => {
      if (raw.length) c.setVisibleRange({ from: timeAt(0), to: timeAt(raw.length + 2) });
    },
    coordinateToLogical: (x: number) => frame?.xToLogical(x) ?? null,
    logicalToCoordinate: (l: number) => frame?.logicalToX(l) ?? null,
    coordinateToTime: (x: number) => {
      const bars = raw;
      const i = frame ? Math.round(frame.xToLogical(x)) : -1;
      return bars[i] ? bars[i].time / 1000 : null;
    },
    options: () => ({ barSpacing: frame?.spacing ?? 6 }),
    width: () => frame?.width ?? 0,
    height: () => {
      const canvas = host.querySelector("canvas");
      return frame && canvas ? Math.max(0, size().h - frame.top - frame.height) : 0;
    },
    subscribeVisibleLogicalRangeChange: (f: (r: unknown) => void) => onRange.add(f),
    unsubscribeVisibleLogicalRangeChange: (f: (r: unknown) => void) => onRange.delete(f),
  };
  const crosshair = new Map<unknown, () => void>();
  const clicks = new Map<unknown, () => void>();

  const facade = {
    timeScale: () => timeScale,
    priceScale: () => ({
      width: () => (frame ? Math.max(0, size().w - frame.left - frame.width) : 0),
      applyOptions: (o: Options) => {
        if (o.autoScale === true) c.renderer.set("autoScale", true);
      },
    }),
    applyOptions: (o: Options) => {
      const mode = (o.crosshair as { mode?: number } | undefined)?.mode;
      // 2 = hidden (the dot and arrow cursors)
      if (mode !== undefined)
        c.renderer.set(
          "crosshairOverride",
          mode === 2 ? { vertical: false, horizontal: false } : null,
        );
    },
    addSeries: (def: { type: string }, o: Options = {}, pane?: number) => {
      if (pane !== undefined) return addStudy(def.type, o, pane);
      // No pane number: the chart type itself (line, area, Heikin Ashi...).
      const color = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : undefined);
      c.renderer.applyConfig({
        ...(def.type === "Line" ? { line: { color: color("color"), width: 2 } } : {}),
        ...(def.type === "Area"
          ? {
              area: {
                lineColor: color("lineColor"),
                topColor: color("topColor"),
                bottomColor: color("bottomColor"),
                width: 2,
              },
            }
          : {}),
        ...(def.type === "Bar"
          ? { bars: { upColor: color("upColor"), downColor: color("downColor") } }
          : {}),
      } as never);
      if (def.type === "Candlestick") candleLook(o);
      c.renderer.set("priceStyle", PRICE_STYLES[def.type]);
      return { setData: () => {}, update: () => {}, style: true };
    },
    removeSeries: (s: { study?: Study; style?: boolean }) => {
      if (s.style) c.renderer.set("priceStyle", "candles");
      else {
        studies = studies.filter((x) => x !== s.study);
        syncStudies();
      }
    },
    panes: () => [], // Vela shares the height itself: 3 parts price, 1 part per indicator
    subscribeCrosshairMove: (f: () => void) =>
      crosshair.set(
        f,
        c.renderer.onCrosshairMove(() => f()),
      ),
    unsubscribeCrosshairMove: (f: () => void) => {
      crosshair.get(f)?.();
      crosshair.delete(f);
    },
    subscribeClick: (f: () => void) =>
      clicks.set(
        f,
        c.renderer.onClick(() => f()),
      ),
    unsubscribeClick: (f: () => void) => {
      clicks.get(f)?.();
      clicks.delete(f);
    },
  };

  // ---- Light and dark ----
  const dress = () => {
    palette = colors();
    c.setTheme(theme());
    const line = `color-mix(in srgb, ${palette.foreground} 5%, ${palette.surface})`;
    const grid = mixed(line) ?? palette.surface;
    c.renderer.applyConfig({
      layout: { textColor: css("--color-muted"), fontSize: 12 },
      grid: {
        vertLines: { visible: true, color: grid },
        horzLines: { visible: true, color: grid },
      },
      priceScale: { borderColor: palette.surface },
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
    chart: facade as unknown as IChartApi,
    candles: main as unknown as ISeriesApi<"Candlestick">,
    volume: volume as unknown as ISeriesApi<"Histogram">,
    markers: {
      setMarkers: (list: OverlayMarker[]) => {
        markers = list;
        schedule();
      },
    } as unknown as ISeriesMarkersPluginApi<Time>,
    load(symbol, timeframe) {
      const key = `${symbol}|${timeframe}`;
      settle?.(false); // a newer request replaces one still waiting
      settle = null;
      if (loaded?.key === key && (raw.length || !loaded.ok)) return Promise.resolve(loaded.ok);
      const done = new Promise<boolean>((resolve) => (settle = resolve));
      if (key !== marketKey) {
        marketKey = key;
        loaded = null;
        void c.setMarket({ symbol, timeframe, bars: HISTORY });
      }
      return done;
    },
    setVolumeColors(up, down) {
      volumeUp = up;
      volumeDown = down;
      refresh();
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
