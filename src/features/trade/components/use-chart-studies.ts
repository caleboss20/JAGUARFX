"use client";
/**
 * Chart types and indicators on top of the main chart.
 *
 * The real candles (the series drawings, the magnet, order lines and bar
 * replay all read from) always stay on the chart. For chart types that don't
 * look like candles, they're made see-through and a "display" series is drawn
 * from them instead (Heikin Ashi, bars, line, area). Indicators are extra line
 * series: moving averages and Bollinger Bands on the price, RSI and MACD in
 * their own panes underneath.
 *
 * Everything follows the real candles through `subscribeDataChanged`: a new
 * history recomputes everything, a live tick redraws just the newest point,
 * at most once a frame.
 */
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useEffect, type RefObject } from "react";
import {
  atr,
  bollinger,
  ema,
  heikinAshi,
  macd,
  rsi,
  sma,
  stochastic,
  type ChartType,
  type IndicatorSettings,
  type Series,
} from "../chart-studies";
import { candleColors } from "./candle-style";
import { readPalette, withAlpha } from "./trade-chart";

/** Line colours, the same ones TradingView uses for these indicators. */
export const STUDY_COLORS = {
  sma: "#2962ff",
  ema: "#ff6d00",
  bb: "#089981",
  rsi: "#7e57c2",
  macd: "#2962ff",
  signal: "#ff6d00",
  atr: "#d81b60",
  stoch: "#2962ff",
} as const;

type Bar = { time: Time; open: number; high: number; low: number; close: number };
type Palette = ReturnType<typeof readPalette>;

const CLEAR = "rgba(0, 0, 0, 0)";

/** How the real candles look for a chart type. */
export function mainCandleOptions(type: ChartType, style: string, p: Palette) {
  const c = candleColors(style, p);
  if (type === "candles") return { ...c, lastValueVisible: true, priceLineVisible: true };
  if (type === "hollow") {
    // Like TradingView: a rising candle is an empty outline, a falling one is filled.
    const up = style === "color" ? p.profit : p.foreground;
    const down = style === "color" ? p.loss : p.foreground;
    return {
      upColor: CLEAR,
      downColor: down,
      borderVisible: true,
      borderUpColor: up,
      borderDownColor: down,
      wickUpColor: up,
      wickDownColor: down,
      lastValueVisible: true,
      priceLineVisible: true,
    };
  }
  // Another series draws the chart: these candles stay (so drawings, markers and
  // order lines keep working) but can't be seen.
  return {
    upColor: CLEAR,
    downColor: CLEAR,
    borderVisible: false,
    borderUpColor: CLEAR,
    borderDownColor: CLEAR,
    wickUpColor: CLEAR,
    wickDownColor: CLEAR,
    lastValueVisible: false,
    priceLineVisible: false,
  };
}

/** A line series point, or a gap while the indicator has too little history. */
const points = (bars: Bar[], s: Series) =>
  bars.map((b, i) => (s[i] === null ? { time: b.time } : { time: b.time, value: s[i]! }));

type Study = {
  series: ISeriesApi<SeriesType>;
  /** The series' data for these candles. */
  data: (bars: Bar[]) => object[];
};

export function useChartStudies({
  chartRef,
  candlesRef,
  containerRef,
  chartGen,
  chartType,
  candleStyle,
  indicators,
}: {
  chartRef: RefObject<IChartApi | null>;
  candlesRef: RefObject<ISeriesApi<"Candlestick"> | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  chartGen: number;
  chartType: ChartType;
  candleStyle: string;
  indicators: IndicatorSettings;
}) {
  const key = JSON.stringify(indicators);

  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const el = containerRef.current;
    if (!chart || !candles || !el) return;
    const ind: IndicatorSettings = JSON.parse(key);
    let studies: Study[] = [];
    /** MACD's series: its decimals follow the market's price (2 for BTC, 5 for EUR/USD). */
    let macdSeries: ISeriesApi<SeriesType>[] = [];

    const build = () => {
      for (const s of studies) chart.removeSeries(s.series);
      studies = [];
      macdSeries = [];
      const p = readPalette(el);
      candles.applyOptions(mainCandleOptions(chartType, candleStyle, p));
      const add = <T extends SeriesType>(
        series: ISeriesApi<T>,
        data: (bars: Bar[]) => object[],
      ) => {
        studies.push({ series: series as ISeriesApi<SeriesType>, data });
        // Pane indicators in price units (MACD, ATR) show the market's decimals;
        // RSI and Stochastic are 0-100 and keep their own.
        const t = series.options().title ?? "";
        if (series.getPane().paneIndex() > 0 && !/^(RSI|Stoch|%D)/.test(t))
          macdSeries.push(series as ISeriesApi<SeriesType>);
        return series;
      };
      const closes = (bars: Bar[]) => bars.map((b) => b.close);
      const quiet = { lastValueVisible: false, priceLineVisible: false };

      // ---- The chart type's own series (drawn under the indicators) ----
      if (chartType === "heikin")
        add(chart.addSeries(CandlestickSeries, candleColors(candleStyle, p)), heikinAshi);
      else if (chartType === "bars")
        add(
          chart.addSeries(BarSeries, {
            upColor: candleStyle === "color" ? p.profit : p.foreground,
            downColor: candleStyle === "color" ? p.loss : p.muted,
            thinBars: false,
          }),
          (bars) => bars,
        );
      else if (chartType === "line")
        add(chart.addSeries(LineSeries, { color: p.brand, lineWidth: 2 }), (bars) =>
          bars.map((b) => ({ time: b.time, value: b.close })),
        );
      else if (chartType === "area")
        add(
          chart.addSeries(AreaSeries, {
            lineColor: p.brand,
            topColor: withAlpha(p.brand, 0.35),
            bottomColor: withAlpha(p.brand, 0.02),
            lineWidth: 2,
          }),
          (bars) => bars.map((b) => ({ time: b.time, value: b.close })),
        );

      // ---- Indicators on the price ----
      if (ind.sma.on)
        add(
          chart.addSeries(LineSeries, {
            ...quiet,
            color: STUDY_COLORS.sma,
            lineWidth: 2,
            title: `MA ${ind.sma.period}`,
            crosshairMarkerVisible: false,
          }),
          (bars) => points(bars, sma(closes(bars), ind.sma.period)),
        );
      if (ind.ema.on)
        add(
          chart.addSeries(LineSeries, {
            ...quiet,
            color: STUDY_COLORS.ema,
            lineWidth: 2,
            title: `EMA ${ind.ema.period}`,
            crosshairMarkerVisible: false,
          }),
          (bars) => points(bars, ema(closes(bars), ind.ema.period)),
        );
      if (ind.bb.on) {
        const band = (part: "upper" | "mid" | "lower") =>
          add(
            chart.addSeries(LineSeries, {
              ...quiet,
              color: withAlpha(STUDY_COLORS.bb, part === "mid" ? 0.9 : 0.7),
              lineWidth: 1,
              lineStyle: part === "mid" ? LineStyle.Dashed : LineStyle.Solid,
              crosshairMarkerVisible: false,
            }),
            (bars) => points(bars, bollinger(closes(bars), ind.bb.period, ind.bb.mult)[part]),
          );
        band("upper");
        band("mid");
        band("lower");
      }

      // ---- Indicators in their own panes ----
      let pane = 1;
      if (ind.rsi.on) {
        const at = pane++;
        const line = add(
          chart.addSeries(
            LineSeries,
            {
              color: STUDY_COLORS.rsi,
              lineWidth: 2,
              priceLineVisible: false,
              title: `RSI ${ind.rsi.period}`,
              // Always show the full 0-100 range, like every RSI chart.
              autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
              priceFormat: { type: "price", precision: 1, minMove: 0.1 },
            },
            at,
          ),
          (bars) => points(bars, rsi(closes(bars), ind.rsi.period)),
        );
        for (const [price, title] of [
          [70, "Overbought"],
          [30, "Oversold"],
        ] as const)
          line.createPriceLine({
            price,
            color: withAlpha(p.muted, 0.7),
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title,
          });
      }
      if (ind.macd.on) {
        const at = pane++;
        const { fast, slow, signal } = ind.macd;
        const calc = (bars: Bar[]) => macd(closes(bars), fast, slow, signal);
        // The histogram is drawn first so the lines sit on top of it.
        add(chart.addSeries(HistogramSeries, quiet, at), (bars) => {
          const h = calc(bars).hist;
          return bars.map((b, i) => {
            const v = h[i];
            if (v === null) return { time: b.time };
            const prev = h[i - 1] ?? 0;
            const grow = Math.abs(v) >= Math.abs(prev);
            const base = v >= 0 ? p.profit : p.loss;
            return { time: b.time, value: v, color: withAlpha(base, grow ? 0.75 : 0.35) };
          });
        });
        add(
          chart.addSeries(
            LineSeries,
            {
              ...quiet,
              color: STUDY_COLORS.macd,
              lineWidth: 2,
              title: `MACD ${fast} ${slow} ${signal}`,
            },
            at,
          ),
          (bars) => points(bars, calc(bars).line),
        );
        add(
          chart.addSeries(
            LineSeries,
            { ...quiet, color: STUDY_COLORS.signal, lineWidth: 1, title: "Signal" },
            at,
          ),
          (bars) => points(bars, calc(bars).signal),
        );
      }
      if (ind.stoch.on) {
        const at = pane++;
        const { k, smooth, d } = ind.stoch;
        const calc = (bars: Bar[]) => stochastic(bars, k, smooth, d);
        const zeroTo100 = {
          autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
          priceFormat: { type: "price" as const, precision: 1, minMove: 0.1 },
        };
        const kLine = add(
          chart.addSeries(
            LineSeries,
            {
              ...quiet,
              ...zeroTo100,
              color: STUDY_COLORS.stoch,
              lineWidth: 2,
              title: `Stoch ${k} ${smooth} ${d}`,
            },
            at,
          ),
          (bars) => points(bars, calc(bars).k),
        );
        add(
          chart.addSeries(
            LineSeries,
            { ...quiet, ...zeroTo100, color: STUDY_COLORS.signal, lineWidth: 1, title: "%D" },
            at,
          ),
          (bars) => points(bars, calc(bars).d),
        );
        for (const [price, title] of [
          [80, "Overbought"],
          [20, "Oversold"],
        ] as const)
          kLine.createPriceLine({
            price,
            color: withAlpha(p.muted, 0.7),
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title,
          });
      }
      if (ind.atr.on) {
        const at = pane++;
        add(
          chart.addSeries(
            LineSeries,
            {
              color: STUDY_COLORS.atr,
              lineWidth: 2,
              priceLineVisible: false,
              title: `ATR ${ind.atr.period}`,
            },
            at,
          ),
          (bars) => points(bars, atr(bars, ind.atr.period)),
        );
      }
      // Indicator panes take a quarter of the height each at most; price keeps the rest.
      const panes = chart.panes();
      if (panes.length > 1) {
        panes[0].setStretchFactor(
          panes.length === 2 ? 3 : panes.length === 3 ? 2.4 : 1.6 + panes.length * 0.3,
        );
        for (const pn of panes.slice(1)) pn.setStretchFactor(1);
      }
      sync("full");
    };

    let frame = 0;
    let pending: "full" | "update" | null = null;
    const sync = (scope: "full" | "update") => {
      const bars = (candles.data() as Partial<Bar>[]).filter(
        (b): b is Bar => typeof b.close === "number",
      );
      const last = bars.at(-1)?.close;
      if (scope === "full" && last && macdSeries.length) {
        const precision = last >= 100 ? 2 : last >= 1 ? 5 : 7;
        for (const m of macdSeries)
          m.applyOptions({ priceFormat: { type: "price", precision, minMove: 10 ** -precision } });
      }
      for (const s of studies) {
        const data = s.data(bars);
        if (scope === "update" && data.length) s.series.update(data[data.length - 1] as never);
        else s.series.setData(data as never);
      }
    };
    const onData = (scope: "full" | "update") => {
      // A full reload wins over a tick waiting in the same frame.
      pending = pending === "full" ? "full" : scope;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const s = pending ?? "full";
        pending = null;
        try {
          sync(s);
        } catch {
          // An update for an older candle (e.g. bar replay stepping back): redraw it all.
          sync("full");
        }
      });
    };

    build();
    candles.subscribeDataChanged(onData);
    // Dark / light mode: colours are baked into the series, so rebuild them.
    const observer = new MutationObserver(build);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      candles.unsubscribeDataChanged(onData);
      // The chart may already be gone when the page closes.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- we want the live value: is this chart still on the page?
      if (chartRef.current === chart)
        for (const s of studies) {
          try {
            chart.removeSeries(s.series);
          } catch {}
        }
    };
  }, [chartRef, candlesRef, containerRef, chartGen, chartType, candleStyle, key]);
}
