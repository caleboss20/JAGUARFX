/**
 * Your best and worst hours, shaded on the chart: a soft green band behind
 * the candles in the hours your trades made money, a soft red one where they
 * lost it (from Mirror's hours, your own closed trades, your local time).
 * Only on timeframes of one hour or less, where an hour is wider than a bar.
 *
 * Painted behind the candles, so it never covers them, drawings or lines.
 */
import type { CandleSeries, ChartApi } from "@/features/charting/chart-api";

export type HourBands = { best: number[]; worst: number[] };

export class HoursShade {
  private bands: HourBands | null = null;
  private colors = { good: "", bad: "" };
  /** Bar length in ms; 0 hides the shading. */
  private barMs = 0;
  private redraw: () => void;

  constructor(
    private chart: ChartApi,
    private candles: CandleSeries,
  ) {
    this.redraw = candles.drawBehind((g, ratio) => this.draw(g, ratio));
  }

  set(bands: HourBands | null, barMs: number, colors: { good: string; bad: string }) {
    this.bands = bands;
    this.barMs = barMs;
    this.colors = colors;
    this.redraw();
  }

  private draw(g: CanvasRenderingContext2D, ratio: number) {
    const { bands } = this;
    if (!bands || !this.barMs || this.barMs > 3_600_000) return;
    if (!bands.best.length && !bands.worst.length) return;
    const ts = this.chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    const data = this.candles.data();
    const from = Math.max(0, Math.floor(range.from));
    const to = Math.min(data.length - 1, Math.ceil(range.to));
    const spacing = ts.spacing();
    for (let i = from; i <= to; i++) {
      const hour = new Date(data[i].time * 1000).getHours();
      const color = bands.best.includes(hour)
        ? this.colors.good
        : bands.worst.includes(hour)
          ? this.colors.bad
          : null;
      const x = color && ts.logicalToCoordinate(i);
      if (!color || x === null) continue;
      g.fillStyle = color;
      // Whole pixels, edge to edge, so neighbouring bars join into one band.
      const a = Math.round((Number(x) - spacing / 2) * ratio);
      const b = Math.round((Number(x) + spacing / 2) * ratio);
      g.fillRect(a, 0, b - a, g.canvas.height);
    }
  }
}
