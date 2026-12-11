/**
 * Jaguar's indicators on a Vela chart.
 *
 * The maths and the look stay ours (chart-studies.ts, use-chart-studies.ts),
 * so every value is the same on both charts. This file only hands the finished
 * lines to Vela, which draws them: one carrier per pane, the price pane first.
 */
import type { NativeIndicatorContext, NativeIndicatorDescriptor } from "@luxalgo/vela/plugin";

export const STUDIES = "jaguar.studies";

type Point = { time: number; value?: number; color?: string };
export type StudyLine = {
  id: string;
  kind: "line" | "step" | "circles" | "columns";
  /** Times in seconds, one point per candle; no value = a gap. */
  data: Point[];
  color: string;
  width: number;
  dash: "solid" | "dashed" | "dotted";
  title: string;
  /** Guide lines (70 and 30 on the RSI). */
  levels: { price: number; title: string; color: string }[];
};

type Output = Parameters<NativeIndicatorContext["emit"]>[0];
type Carrier = { ctx: NativeIndicatorContext; draw: () => void };
/** Running carriers by the key given in their settings ("chart id:pane"). */
const carriers = new Map<string, Carrier>();
const sources = new Map<string, () => StudyLine[]>();

export function setStudySource(key: string, lines: (() => StudyLine[]) | null) {
  if (lines) sources.set(key, lines);
  else sources.delete(key);
}
export const drawStudies = (key: string) => carriers.get(key)?.draw();

/** One value per candle on the chart, matched by time. */
export function alignPoints(bars: readonly { time: number }[], data: Point[]) {
  let j = 0;
  return bars.map((b) => {
    while (j < data.length && data[j].time * 1000 < b.time) j++;
    const p = data[j];
    if (!p || p.time * 1000 !== b.time) return { time: b.time, value: null };
    return { time: b.time, value: p.value ?? null, ...(p.color ? { color: p.color } : {}) };
  });
}

export const studiesIndicator: NativeIndicatorDescriptor = {
  type: STUDIES,
  title: "", // it would be put before each line's own name ("RSI 14")
  paneHint: "price",
  overlay: true,
  legend: false, // Jaguar shows its own chips
  catalog: false,
  multiInstance: true,
  inputsSchema: () => [],
  defaultInputs: () => ({ key: "" }),
  create: () => {
    let key = "";
    let carrier: Carrier | null = null;
    const draw = () => carrier?.draw();
    return {
      start(ctx, inputs) {
        key = String(inputs.key ?? "");
        const own = !key.endsWith(":0");
        carrier = {
          ctx,
          draw: () => {
            const lines = sources.get(key)?.() ?? [];
            const bars = ctx.bars();
            const out: Output = {
              paneHint: own ? "new" : "price",
              series: lines.map((l) => ({
                id: l.id,
                kind: l.kind,
                title: l.title,
                paneId: "",
                points: alignPoints(bars, l.data),
                style: {
                  color: l.color,
                  width: l.width,
                  lineStyle: l.dash,
                  // A base on a line would pull the scale down to it.
                  ...(l.kind === "columns" ? { base: 0 } : {}),
                },
                // On the price pane only the price decides the zoom.
                display: { priceScale: own },
              })),
              priceLines: lines.flatMap((l) =>
                l.levels.map((v, i) => ({
                  id: `${l.id}-level-${i}`,
                  paneId: "",
                  price: v.price,
                  title: v.title,
                  color: v.color,
                  lineStyle: "dashed" as const,
                  width: 1,
                })),
              ),
            };
            ctx.emit(out);
          },
        };
        carriers.set(key, carrier);
        draw();
      },
      onBars: draw,
      onViewport: () => {},
      setInputs: draw,
      suspend: () => {},
      resume: draw,
      stop() {
        if (carriers.get(key) === carrier) carriers.delete(key);
        carrier = null;
      },
    };
  },
};

export const FEED = "jaguar.feed";
type Bars = ReturnType<NativeIndicatorContext["bars"]>;
const feeds = new Map<string, (bars: Bars) => void>();

/** Told the chart's real candles at every change: loads, ticks, older history, replay. */
export function setFeed(key: string, listener: ((bars: Bars) => void) | null) {
  if (listener) feeds.set(key, listener);
  else feeds.delete(key);
}

/**
 * Draws nothing. Vela keeps the candles itself (and remembers them between
 * charts, so watching what it downloads isn't enough); an indicator is the
 * supported way to read them.
 */
export const feedIndicator: NativeIndicatorDescriptor = {
  type: FEED,
  title: "Candles",
  paneHint: "price",
  overlay: true,
  legend: false,
  catalog: false,
  multiInstance: true,
  inputsSchema: () => [],
  defaultInputs: () => ({ key: "" }),
  create: () => {
    let tell = () => {};
    return {
      start(ctx, inputs) {
        tell = () => feeds.get(String(inputs.key ?? ""))?.(ctx.bars());
        ctx.emit({ paneHint: "price", series: [] });
        tell();
      },
      onBars: () => tell(),
      onViewport: () => {},
      setInputs: () => tell(),
      suspend: () => {},
      resume: () => tell(),
      stop: () => {
        tell = () => {};
      },
    };
  },
};
