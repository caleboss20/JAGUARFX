/**
 * Jaguar's own canvas over a Vela chart: order lines with their tags, alert
 * lines, and the entry, exit and news markers on candles. Painted in the same
 * frame as the candles, so nothing lags behind when you scroll.
 */
import { formatQuote, priceDecimals } from "@/lib/format";
import type { Marker } from "./chart-api";
import type { ChartFrame } from "./frame-layer";

export type OverlayLine = {
  price: number;
  title: string;
  color: string;
  width: number;
  dashed: boolean;
  tag: boolean;
};
type Colors = { surface: string; foreground: string; brand: string; font: string };

/** White or dark text, whichever reads better. Amber always gets white (Jaguar's style). */
export function inkOn(color: string, c: Colors): string {
  const n = /^#([0-9a-f]{6})$/i.exec(color);
  if (!n || color.toLowerCase() === c.brand.toLowerCase()) return "#ffffff";
  const v = parseInt(n[1], 16);
  const light = 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return light > 160 ? "#131722" : "#ffffff";
}
/** "rgba(22, 163, 74, 0.75)" and "#16a34a" both give "#16a34a" (tags are never see-through). */
function solid(color: string): string {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  if (!m) return color;
  return `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
}

/** Makes the canvas sharp on this screen and clears it; returns its 2D context. */
export function prepareCanvas(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = window.devicePixelRatio || 1;
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** Height of a price tag on the axis, in px (shared with the tests that space tags out). */
export const TAG_H = 16;

/**
 * Where each price tag goes, so none covers another or the live price: tags
 * move away from the live price, up or down, only as far as they must.
 */
export function spreadTags(ys: number[], liveY: number): number[] {
  const out = [...ys];
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
  let edge = Number.isFinite(liveY) ? liveY : -Infinity;
  for (const i of order.filter((i) => !(ys[i] <= liveY)))
    edge = out[i] = Math.max(ys[i], edge + TAG_H);
  edge = Number.isFinite(liveY) ? liveY : Infinity;
  for (const i of order.filter((i) => ys[i] <= liveY).reverse())
    edge = out[i] = Math.min(ys[i], edge - TAG_H);
  return out;
}

export function paintOverlay(
  canvas: HTMLCanvasElement,
  size: { w: number; h: number },
  f: ChartFrame,
  lines: Iterable<OverlayLine>,
  markers: Marker[],
  highLow: (timeSec: number) => { high: number; low: number } | null,
  c: Colors,
  /** The live price: Vela shows its tag, so ours move beside it. */
  lastPrice?: number,
) {
  const g = prepareCanvas(canvas, size.w, size.h);
  if (!g) return;
  const right = f.left + f.width;
  const bottom = f.top + f.height;
  g.textBaseline = "middle";

  // ---- Markers on candles ----
  g.save();
  g.beginPath();
  g.rect(f.left, f.top, f.width, f.height);
  g.clip();
  g.font = `500 10px ${c.font}`;
  g.textAlign = "center";
  const r = Math.max(4, Math.min(7, f.spacing * 0.45));
  /** Several markers on one candle stack instead of covering each other. */
  const used = new Map<string, number>();
  for (const m of markers) {
    const hl = highLow(m.time);
    if (!hl) continue;
    const x = f.xOf(m.time * 1000);
    if (x < f.left - 60 || x > right + 60) continue;
    const below = m.position === "belowBar";
    const dir = below ? 1 : -1;
    const slot = `${m.time}${below}`;
    const gap = used.get(slot) ?? 0;
    used.set(slot, gap + r * 2 + (m.text ? 18 : 6));
    const y =
      m.price !== undefined && Number.isFinite(f.yOf(m.price))
        ? f.yOf(m.price)
        : f.yOf(below ? hl.low : hl.high) + dir * (r + 6 + gap);
    g.fillStyle = m.color;
    g.beginPath();
    if (m.shape === "circle") g.arc(x, y, r, 0, Math.PI * 2);
    else if (m.shape === "square") g.rect(x - r, y - r, r * 2, r * 2);
    else {
      const up = m.shape === "arrowUp" ? -1 : 1;
      g.moveTo(x, y + up * r);
      g.lineTo(x + r, y);
      g.lineTo(x + r * 0.4, y);
      g.lineTo(x + r * 0.4, y - up * r);
      g.lineTo(x - r * 0.4, y - up * r);
      g.lineTo(x - r * 0.4, y);
      g.lineTo(x - r, y);
      g.closePath();
    }
    g.fill();
    if (m.text) g.fillText(m.text, x, y + dir * (r + 8));
  }
  g.restore();

  // ---- Order and alert lines ----
  const liveY = lastPrice ? f.yOf(lastPrice) : NaN;
  const shown = [...lines]
    .map((l) => ({ l, y: f.yOf(l.price) }))
    .filter(({ y }) => Number.isFinite(y) && y >= f.top && y <= bottom);
  const tagged = shown.filter(({ l }) => l.tag);
  const places = spreadTags(
    tagged.map(({ y }) => y),
    liveY,
  );
  const tagY = new Map(tagged.map(({ l }, i) => [l, places[i]]));
  for (const { l, y } of shown) {
    g.strokeStyle = l.color;
    g.lineWidth = l.width;
    g.setLineDash(l.dashed ? [2 * l.width, 2 * l.width] : []);
    g.beginPath();
    const crisp = l.width % 2 ? Math.round(y) + 0.5 : Math.round(y);
    g.moveTo(f.left, crisp);
    g.lineTo(right, crisp);
    g.stroke();
    g.setLineDash([]);
    const ty = tagY.get(l);
    if (ty === undefined) continue;
    const fill = solid(l.color);
    const ink = inkOn(fill, c);
    g.font = `500 10px ${c.font}`;
    g.textAlign = "left";
    const price = formatQuote(l.price, priceDecimals(l.price));
    g.fillStyle = fill;
    g.fillRect(right, ty - TAG_H / 2, size.w - right, TAG_H);
    g.fillStyle = ink;
    g.fillText(price, right + 5, ty + 0.5);
    if (l.title) {
      const w = g.measureText(l.title).width + 10;
      g.fillStyle = fill;
      g.fillRect(right - w, ty - TAG_H / 2, w, TAG_H);
      g.fillStyle = ink;
      g.fillText(l.title, right - w + 5, ty + 0.5);
    }
  }
}
