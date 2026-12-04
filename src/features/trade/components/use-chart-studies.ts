"use client";
/**
 * Chart types and indicators on top of the main chart.
 *
 * The real candles (the series drawings, the magnet, order lines and bar
 * replay all read from) always stay on the chart. For chart types that don't
 * look like candles, they're made see-through and a "display" series is drawn
 * from them instead (Heikin Ashi, bars, line, area). Indicators (the list from
 * indicators.ts, any number, the same one several times) are extra series:
 * trend lines and bands on the price, oscillators each in its own pane underneath.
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
  LineType,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useEffect, type RefObject } from "react";
import {
  adx,
  atr,
  bollinger,
  cci,
  donchian,
  ema,
  heikinAshi,
  ichimoku,
  keltner,
  macd,
  obv,
  pivots,
  psar,
  roc,
  rsi,
  sma,
  smaSeries,
  stochastic,
  supertrend,
  vwap,
  williamsR,
  wma,
  type ChartType,
  type Series,
  type TimedBar,
} from "../chart-studies";
import { INDICATORS, indicatorLabel, type Indicator } from "../indicators";
import { candleColors } from "./candle-style";
import { readPalette, withAlpha } from "./trade-chart";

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
  volumeRef,
  chartGen,
  chartType,
  candleStyle,
  indicators,
}: {
  chartRef: RefObject<IChartApi | null>;
  candlesRef: RefObject<ISeriesApi<"Candlestick"> | null>;
  volumeRef: RefObject<ISeriesApi<"Histogram"> | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  chartGen: number;
  chartType: ChartType;
  candleStyle: string;
  indicators: Indicator[];
}) {
  const key = JSON.stringify(indicators);

  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const el = containerRef.current;
    if (!chart || !candles || !el) return;
    const list: Indicator[] = JSON.parse(key);
    let studies: Study[] = [];
    /** Pane series in price units (MACD, ATR): decimals follow the market (2 for BTC, 5 for EUR/USD). */
    let macdSeries: ISeriesApi<SeriesType>[] = [];
    /** Volume per candle time, for VWAP and OBV. */
    const volumes = () => {
      const m = new Map<number, number>();
      for (const v of (volumeRef.current?.data() ?? []) as { time: Time; value?: number }[])
        m.set(Number(v.time), v.value ?? 0);
      return m;
    };
    const timed = (bars: Bar[]): TimedBar[] => {
      const vol = volumes();
      return bars.map((b) => ({ ...b, time: Number(b.time), volume: vol.get(Number(b.time)) }));
    };

    const build = () => {
      for (const s of studies) chart.removeSeries(s.series);
      studies = [];
      macdSeries = [];
      const p = readPalette(el);
      candles.applyOptions(mainCandleOptions(chartType, candleStyle, p));
      const add = <T extends SeriesType>(
        series: ISeriesApi<T>,
        data: (bars: Bar[]) => object[],
        priceUnits = false,
      ) => {
        studies.push({ series: series as ISeriesApi<SeriesType>, data });
        if (priceUnits) macdSeries.push(series as ISeriesApi<SeriesType>);
        return series;
      };
      const closes = (bars: Bar[]) => bars.map((b) => b.close);
      const quiet = { lastValueVisible: false, priceLineVisible: false };

      /** A plain line series for one output of an indicator. */
      const line = (
        at: number,
        color: string,
        title: string,
        data: (bars: Bar[]) => Series,
        opts: Record<string, unknown> = {},
        priceUnits = false,
      ) =>
        add(
          chart.addSeries(
            LineSeries,
            {
              ...quiet,
              color,
              lineWidth: 2,
              title,
              crosshairMarkerVisible: false,
              ...opts,
            },
            at,
          ),
          (bars) => points(bars, data(bars)),
          priceUnits,
        );
      /** Dashed guide lines (70 / 30, +100 / −100...) in an indicator's pane. */
      const guides = (series: ISeriesApi<SeriesType>, levels: [number, string][]) => {
        for (const [price, title] of levels)
          series.createPriceLine({
            price,
            color: withAlpha(p.muted, 0.7),
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title,
          });
      };
      const fixed = (min: number, max: number, precision = 1) => ({
        autoscaleInfoProvider: () => ({ priceRange: { minValue: min, maxValue: max } }),
        priceFormat: { type: "price" as const, precision, minMove: 10 ** -precision },
      });
      const decimals = (precision: number) => ({
        priceFormat: { type: "price" as const, precision, minMove: 10 ** -precision },
      });
      const band = (
        at: number,
        color: string,
        calc: (bars: Bar[]) => { upper: Series; mid: Series; lower: Series },
      ) => {
        for (const part of ["upper", "mid", "lower"] as const)
          line(at, withAlpha(color, part === "mid" ? 0.9 : 0.7), "", (bars) => calc(bars)[part], {
            lineWidth: 1,
            lineStyle: part === "mid" ? LineStyle.Dashed : LineStyle.Solid,
          });
      };

      const drawIndicator = (ind: Indicator, at: number) => {
        const c = ind.color;
        const pr = ind.params;
        const title = indicatorLabel(ind);
        switch (ind.type) {
          case "sma":
            line(at, c, title, (bars) => sma(closes(bars), pr.period));
            return;
          case "ema":
            line(at, c, title, (bars) => ema(closes(bars), pr.period));
            return;
          case "wma":
            line(at, c, title, (bars) => wma(closes(bars), pr.period));
            return;
          case "vwap":
            line(at, c, title, (bars) => vwap(timed(bars)));
            return;
          case "bb":
            band(at, c, (bars) => bollinger(closes(bars), pr.period, pr.mult));
            return;
          case "keltner":
            band(at, c, (bars) => keltner(bars, pr.period, pr.mult, pr.atr));
            return;
          case "donchian":
            band(at, c, (bars) => donchian(bars, pr.period));
            return;
          case "supertrend":
            // One line, broken where it flips sides (under the price = uptrend).
            add(
              chart.addSeries(
                LineSeries,
                { ...quiet, color: c, lineWidth: 2, title, crosshairMarkerVisible: false },
                at,
              ),
              (bars) => {
                const st = supertrend(bars, pr.period, pr.mult);
                return bars.map((b, i) =>
                  st.line[i] === null || (i > 0 && st.up[i] !== st.up[i - 1])
                    ? { time: b.time }
                    : { time: b.time, value: st.line[i]! },
                );
              },
            );
            return;
          case "psar":
            line(at, c, title, (bars) => psar(bars, pr.step, pr.max), {
              lineVisible: false,
              pointMarkersVisible: true,
              pointMarkersRadius: 1.5,
            });
            return;
          case "ichimoku": {
            const calc = (bars: Bar[]) => ichimoku(bars, pr.conv, pr.base, pr.spanB, pr.shift);
            line(at, c, "", (bars) => calc(bars).tenkan, { lineWidth: 1 });
            line(at, "#ff6d00", "", (bars) => calc(bars).kijun, { lineWidth: 1 });
            line(at, withAlpha("#00acc1", 0.8), "", (bars) => calc(bars).spanA, {
              lineWidth: 1,
            });
            line(at, withAlpha("#7e57c2", 0.8), "", (bars) => calc(bars).spanB, {
              lineWidth: 1,
            });
            line(at, withAlpha(p.muted, 0.8), "", (bars) => calc(bars).lagging, {
              lineWidth: 1,
            });
            return;
          }
          case "pivots": {
            const calc = (bars: Bar[]) => {
              const tb = timed(bars);
              const gap = tb.length > 1 ? tb[tb.length - 1].time - tb[tb.length - 2].time : 3600;
              return pivots(tb, gap < 86400 ? "day" : gap < 7 * 86400 ? "week" : "month");
            };
            for (const k of ["r3", "r2", "r1", "p", "s1", "s2", "s3"] as const)
              line(
                at,
                withAlpha(c, k === "p" ? 1 : 0.6),
                k.toUpperCase(),
                (bars) => calc(bars)[k],
                {
                  lineWidth: 1,
                  lineType: LineType.WithSteps,
                  lineStyle: k === "p" ? LineStyle.Solid : LineStyle.Dashed,
                  lastValueVisible: true,
                  // Far-away levels (R3, S3) mustn't squash the candles: only the
                  // price decides the zoom; levels show when they're in view.
                  autoscaleInfoProvider: () => null,
                },
              );
            return;
          }
          case "rsi": {
            const r = line(at, c, title, (bars) => rsi(closes(bars), pr.period), {
              ...fixed(0, 100),
              priceLineVisible: false,
              lastValueVisible: true,
            });
            if (pr.ma > 0)
              line(
                at,
                "#f9a825",
                `MA ${pr.ma}`,
                (bars) => smaSeries(rsi(closes(bars), pr.period), pr.ma),
                {
                  ...fixed(0, 100),
                  lineWidth: 1,
                },
              );
            guides(r, [
              [70, "Overbought"],
              [30, "Oversold"],
            ]);
            return;
          }
          case "macd": {
            const calc = (bars: Bar[]) => macd(closes(bars), pr.fast, pr.slow, pr.signal);
            // The histogram is drawn first so the lines sit on top of it.
            add(
              chart.addSeries(HistogramSeries, quiet, at),
              (bars) => {
                const h = calc(bars).hist;
                return bars.map((b, i) => {
                  const v = h[i];
                  if (v === null) return { time: b.time };
                  const prev = h[i - 1] ?? 0;
                  const grow = Math.abs(v) >= Math.abs(prev);
                  const base = v >= 0 ? p.profit : p.loss;
                  return { time: b.time, value: v, color: withAlpha(base, grow ? 0.75 : 0.35) };
                });
              },
              true,
            );
            line(at, c, title, (bars) => calc(bars).line, {}, true);
            line(at, "#ff6d00", "Signal", (bars) => calc(bars).signal, { lineWidth: 1 }, true);
            return;
          }
          case "stoch": {
            const calc = (bars: Bar[]) => stochastic(bars, pr.k, pr.smooth, pr.d);
            const k = line(at, c, title, (bars) => calc(bars).k, fixed(0, 100));
            line(at, "#ff6d00", "%D", (bars) => calc(bars).d, { ...fixed(0, 100), lineWidth: 1 });
            guides(k, [
              [80, "Overbought"],
              [20, "Oversold"],
            ]);
            return;
          }
          case "cci": {
            const s = line(at, c, title, (bars) => cci(bars, pr.period), {
              ...decimals(1),
              lastValueVisible: true,
            });
            guides(s, [
              [100, "+100"],
              [-100, "−100"],
            ]);
            return;
          }
          case "williams": {
            const s = line(at, c, title, (bars) => williamsR(bars, pr.period), {
              ...fixed(-100, 0),
              lastValueVisible: true,
            });
            guides(s, [
              [-20, "Overbought"],
              [-80, "Oversold"],
            ]);
            return;
          }
          case "roc": {
            const s = line(at, c, title, (bars) => roc(closes(bars), pr.period), {
              ...decimals(2),
              lastValueVisible: true,
            });
            guides(s, [[0, ""]]);
            return;
          }
          case "adx": {
            const calc = (bars: Bar[]) => adx(bars, pr.period);
            const s = line(at, c, title, (bars) => calc(bars).adx, {
              ...decimals(1),
              lastValueVisible: true,
            });
            line(at, "#2962ff", "+DI", (bars) => calc(bars).plus, { ...decimals(1), lineWidth: 1 });
            line(at, "#e91e63", "−DI", (bars) => calc(bars).minus, {
              ...decimals(1),
              lineWidth: 1,
            });
            guides(s, [[25, "Trending"]]);
            return;
          }
          case "atr":
            line(at, c, title, (bars) => atr(bars, pr.period), { lastValueVisible: true }, true);
            return;
          case "obv":
            line(at, c, title, (bars) => obv(timed(bars)), {
              priceFormat: { type: "volume" },
              lastValueVisible: true,
            });
            return;
        }
      };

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

      // ---- Indicators: on the price, or each in its own pane underneath ----
      let pane = 1;
      for (const ind of list) {
        if (ind.hidden) continue;
        const own = INDICATORS[ind.type].pane === "own";
        drawIndicator(ind, own ? pane++ : 0);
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
  }, [chartRef, candlesRef, volumeRef, containerRef, chartGen, chartType, candleStyle, key]);
}
