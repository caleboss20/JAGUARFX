/**
 * Where things are on a Vela chart, every time it repaints.
 *
 * Vela lets an app add its own layers, and hands them the chart's price and
 * time to pixel maths on each frame. We add two:
 *   top    paints nothing: it passes that maths on, so Jaguar's own overlays
 *          (order lines, markers, drawings) stay glued to the candles
 *   below  a canvas behind the candles, for the volume bars and the shading of
 *          your best and worst hours
 */
import type {
  RendererLayerArgs,
  RendererLayerDefinition,
  RendererLayerInstance,
} from "@luxalgo/vela/plugin";

export type ChartFrame = {
  /** The candles on the chart, oldest first (times in ms). */
  bars: RendererLayerArgs["bars"];
  yOf: (price: number) => number;
  priceAt: (y: number) => number;
  xOf: (timeMs: number) => number;
  /** Candle number (0 = oldest, fractions allowed) to pixels and back. */
  logicalToX: (logical: number) => number;
  xToLogical: (x: number) => number;
  logicalToTime: (logical: number) => number;
  /** Pixels from one candle to the next. */
  spacing: number;
  /** The price pane, in pixels from the top left of the chart's box. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Same when nothing moved: lets listeners skip repeats. */
  key: string;
};

type Listener = (frame: ChartFrame) => void;
type Painter = (frame: ChartFrame, canvas: HTMLCanvasElement) => void;
const listeners = new WeakMap<Element, Listener>();
const painters = new WeakMap<Element, Painter>();

/** Marks the element a chart is built in, so its layers find their listener. */
export const FRAME_ATTR = "data-jaguar-chart";

export function onChartFrame(box: HTMLElement, listener: Listener): () => void {
  listeners.set(box, listener);
  return () => listeners.delete(box);
}

export function onBelowFrame(box: HTMLElement, painter: Painter): () => void {
  painters.set(box, painter);
  return () => painters.delete(box);
}

function readFrame(
  { bars, coords, scale, bounds }: RendererLayerArgs,
  canvas: HTMLCanvasElement,
  box: Element,
): ChartFrame {
  const c = canvas.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const left = c.left - b.left;
  const top = c.top - b.top;
  // Copies: the chart reuses these objects between frames.
  const s = { ...scale };
  const p = { ...bounds };
  const view = coords.visibleLogicalRange();
  return {
    bars,
    yOf: (price) => top + coords.priceToY(price, s, p),
    priceAt: (y) => coords.yToPrice(y - top, s, p),
    xOf: (t) => left + coords.timeToX(t),
    logicalToX: (l) => left + coords.logicalToX(l),
    xToLogical: (x) => coords.xToLogical(x - left),
    logicalToTime: (l) => coords.logicalToTime(l),
    spacing: coords.pxPerBar(),
    left,
    top: top + p.top,
    width: coords.width,
    height: p.height,
    key: [view.from, view.to, s.min, s.max, coords.width, p.top, p.height, bars.length].join(),
  };
}

const layer = (
  hand: (frame: () => ChartFrame, canvas: HTMLCanvasElement, box: Element) => void,
): RendererLayerInstance => {
  let canvas: HTMLCanvasElement | null = null;
  return {
    mount(c) {
      canvas = c;
    },
    render(args) {
      const box = canvas?.closest(`[${FRAME_ATTR}]`);
      if (canvas && box) hand(() => readFrame(args, canvas!, box), canvas, box);
    },
  };
};

export const FRAME_LAYER: RendererLayerDefinition = {
  id: "jaguar.frame",
  placement: "top",
  create: () => layer((frame, _, box) => listeners.get(box)?.(frame())),
};

export const BELOW_LAYER: RendererLayerDefinition = {
  id: "jaguar.below",
  placement: "below-data",
  create: () => layer((frame, canvas, box) => painters.get(box)?.(frame(), canvas)),
};
