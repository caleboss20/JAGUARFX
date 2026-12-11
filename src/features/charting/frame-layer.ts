/**
 * Where things are on a Vela chart, every time it repaints.
 *
 * Vela lets an app add its own layer, and hands it the chart's price and time
 * to pixel maths on each frame. Ours paints nothing: it passes that maths on,
 * so Jaguar's own overlays (the stop and target lines, later the markers) stay
 * glued to the candles while you scroll and zoom.
 */
import type { RendererLayerArgs, RendererLayerDefinition } from "@luxalgo/vela/plugin";

export type ChartFrame = {
  yOf: (price: number) => number;
  priceAt: (y: number) => number;
  xOf: (timeMs: number) => number;
  /** The price pane, in pixels from the top left of the chart's box. */
  left: number;
  top: number;
  width: number;
  height: number;
};

type Listener = (frame: ChartFrame) => void;
const listeners = new WeakMap<Element, Listener>();

/** Marks the element a chart is built in, so its layer finds its listener. */
export const FRAME_ATTR = "data-jaguar-chart";

export function onChartFrame(box: HTMLElement, listener: Listener): () => void {
  listeners.set(box, listener);
  return () => listeners.delete(box);
}

export const FRAME_LAYER: RendererLayerDefinition = {
  id: "jaguar.frame",
  placement: "top",
  create: () => {
    let canvas: HTMLCanvasElement | null = null;
    return {
      mount(c) {
        canvas = c;
      },
      render({ coords, scale, bounds }: RendererLayerArgs) {
        const box = canvas?.closest(`[${FRAME_ATTR}]`);
        const listener = box && listeners.get(box);
        if (!canvas || !box || !listener) return;
        const c = canvas.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        const left = c.left - b.left;
        const top = c.top - b.top;
        // Copies: the chart reuses these objects between frames.
        const s = { ...scale };
        const p = { ...bounds };
        listener({
          yOf: (price) => top + coords.priceToY(price, s, p),
          priceAt: (y) => coords.yToPrice(y - top, s, p),
          xOf: (t) => left + coords.timeToX(t),
          left,
          top: top + p.top,
          width: coords.width,
          height: p.height,
        });
      },
    };
  },
};
