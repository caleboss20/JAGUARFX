/**
 * A trade, shaded behind the candles it ran over: red down to the stop, blue up
 * to the target, and a line from where they got in to where they got out. Used by
 * the journal's replay and the mentor's review. Nothing shows past the last
 * candle on screen, so a replay never gives away the end.
 */
import type { VelaBar } from "./bars";
import type { CandleSeries, ChartApi } from "./chart-api";
import { TP_BLUE, type readPalette } from "./chart-palette";

export type TradeZones = {
  openedAt: number;
  /** null while it is still running. */
  closedAt: number | null;
  entry: number;
  stop: number | null;
  target: number | null;
  exits: { at: number; price: number; won: boolean }[];
};

/** There, but never louder than the candles. */
const OPACITY = 0.1;

export function paintTradeZones(
  g: CanvasRenderingContext2D,
  ratio: number,
  on: { chart: ChartApi; candles: CandleSeries; palette: ReturnType<typeof readPalette> },
  { trade, bars, shown }: { trade: TradeZones; bars: readonly VelaBar[]; shown: number },
) {
  const { chart, candles, palette: p } = on;
  const barAt = (at: number) => bars.findLastIndex((b) => b.time <= at);
  const first = barAt(trade.openedAt);
  const last = Math.min(
    shown - 1,
    trade.closedAt === null ? bars.length - 1 : barAt(trade.closedAt),
  );
  if (first < 0 || last < first) return;
  const scale = chart.timeScale();
  const x1 = scale.logicalToCoordinate(first);
  const x2 = scale.logicalToCoordinate(last);
  const entryY = candles.priceToCoordinate(trade.entry);
  if (x1 === null || x2 === null || entryY === null) return;
  const half = scale.spacing() / 2;
  const [left, right] = [(x1 - half) * ratio, (x2 + half) * ratio];
  const shade = (price: number | null, color: string) => {
    const y = price === null ? null : candles.priceToCoordinate(price);
    if (y === null) return;
    g.fillStyle = color;
    g.fillRect(left, Math.min(y, entryY) * ratio, right - left, Math.abs(y - entryY) * ratio);
  };
  g.save();
  g.globalAlpha = OPACITY;
  shade(trade.stop, p.loss);
  shade(trade.target, TP_BLUE);
  g.globalAlpha = 1;
  for (const x of trade.exits) {
    const bar = barAt(x.at);
    const [endX, endY] = [scale.logicalToCoordinate(bar), candles.priceToCoordinate(x.price)];
    if (bar > last || bar === first || endX === null || endY === null) continue;
    g.strokeStyle = x.won ? p.profit : p.loss;
    g.lineWidth = 1.5 * ratio;
    g.beginPath();
    g.moveTo(x1 * ratio, entryY * ratio);
    g.lineTo(endX * ratio, endY * ratio);
    g.stroke();
  }
  g.restore();
}
