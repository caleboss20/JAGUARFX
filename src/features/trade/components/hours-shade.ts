/**
 * Your best and worst hours, shaded on the chart: a soft green band behind
 * the candles in the hours your trades made money, a soft red one where they
 * lost it (from Mirror's hours, your own closed trades, your local time).
 * Only on timeframes of one hour or less, where an hour is wider than a bar.
 *
 * A lightweight-charts series primitive drawn at the bottom of the pane, so
 * it never covers candles, drawings or lines.
 */
import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from "lightweight-charts";

export type HourBands = { best: number[]; worst: number[] };

type Target = Parameters<IPrimitivePaneRenderer["draw"]>[0];

export class HoursShade implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<"Candlestick"> | null = null;
  private requestUpdate: (() => void) | null = null;
  private bands: HourBands | null = null;
  private colors = { good: "rgba(22,163,74,0.08)", bad: "rgba(220,38,38,0.08)" };
  /** Bar length in ms; 0 hides the shading. */
  private barMs = 0;

  set(bands: HourBands | null, barMs: number, colors?: { good: string; bad: string }) {
    this.bands = bands;
    this.barMs = barMs;
    if (colors) this.colors = colors;
    this.requestUpdate?.();
  }

  attached(p: SeriesAttachedParameter<Time>) {
    this.chart = p.chart;
    this.series = p.series as ISeriesApi<"Candlestick">;
    this.requestUpdate = p.requestUpdate;
  }

  detached() {
    this.chart = this.series = this.requestUpdate = null;
  }

  private view: IPrimitivePaneView = {
    zOrder: () => "bottom",
    renderer: () => ({ draw: (t: Target) => this.draw(t) }),
  };

  paneViews() {
    return [this.view];
  }

  private draw(target: Target) {
    const { chart, series, bands } = this;
    if (!chart || !series || !bands || !this.barMs || this.barMs > 3_600_000) return;
    if (!bands.best.length && !bands.worst.length) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const data = series.data();
    const from = Math.max(0, Math.floor(range.from));
    const to = Math.min(data.length - 1, Math.ceil(range.to));
    const spacing = chart.timeScale().options().barSpacing;
    target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio: hr, bitmapSize }) => {
      for (let i = from; i <= to; i++) {
        const time = data[i].time as UTCTimestamp;
        const hour = new Date(time * 1000).getHours();
        const color = bands.best.includes(hour)
          ? this.colors.good
          : bands.worst.includes(hour)
            ? this.colors.bad
            : null;
        if (!color) continue;
        const x = chart.timeScale().logicalToCoordinate(i as never);
        if (x === null) continue;
        context.fillStyle = color;
        // A hair wider than the bar so neighbouring bars join into one band.
        context.fillRect(
          Math.floor((x - spacing / 2) * hr),
          0,
          Math.ceil((spacing + 0.5) * hr),
          bitmapSize.height,
        );
      }
    });
  }
}
