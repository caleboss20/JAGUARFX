"use client";
/**
 * Chart types and indicators on top of the main chart.
 *
 * The chart draws the candles in the picked shape (Heikin Ashi, bars, line,
 * area) itself. Indicators (the list from indicators.ts, any number, the same
 * one several times) are worked out here, by our own maths: trend lines and
 * bands on the price, oscillators each in its own pane underneath.
 *
 * Everything follows the real candles through `subscribeDataChanged`: a new
 * history or a live tick works the lines out again, at most once a frame.
 */
import { useEffect, type RefObject } from "react";
import type {
  Candle,
  CandleLook,
  CandleSeries,
  ChartApi,
  StudyLook,
  StudyPoint,
  StudySeries,
  VolumeSeries,
} from "@/features/charting/chart-api";
import { onBackground, readPalette, withAlpha } from "@/features/charting/chart-palette";
import {
  adx,
  atr,
  bollinger,
  cci,
  donchian,
  ema,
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

type Bar = Candle;
type Palette = ReturnType<typeof readPalette>;

const CLEAR = "rgba(0, 0, 0, 0)";

/** How the candles look for a chart type. */
function candleLook(type: ChartType, style: string, p: Palette): CandleLook {
  if (type !== "hollow") return candleColors(style, p);
  // A rising candle is an empty outline, a falling one is filled.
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
  };
}

/** A line series point, or a gap while the indicator has too little history. */
const points = (bars: Bar[], s: Series) =>
  bars.map((b, i) => (s[i] === null ? { time: b.time } : { time: b.time, value: s[i]! }));

type Study = {
  series: StudySeries;
  /** The line's points for these candles. */
  data: (bars: Bar[]) => StudyPoint[];
};
type Look = Partial<Omit<StudyLook, "color" | "title">>;

export function useChartStudies({
  chartRef,
  candlesRef,
  containerRef,
  volumeRef,
  chartGen,
  chartType,
  candleStyle,
  background,
  indicators,
}: {
  chartRef: RefObject<ChartApi | null>;
  candlesRef: RefObject<CandleSeries | null>;
  volumeRef: RefObject<VolumeSeries | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  chartGen: number;
  chartType: ChartType;
  candleStyle: string;
  /** A background you chose for the chart (null = Jaguar's own): candles take their ink from it. */
  background: string | null;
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
    /** Volume per candle time, for VWAP and OBV. */
    const volumes = () =>
      new Map((volumeRef.current?.data() ?? []).map((v) => [v.time, v.value] as const));
    const timed = (bars: Bar[]): TimedBar[] => {
      const vol = volumes();
      return bars.map((b) => ({ ...b, volume: vol.get(b.time) }));
    };

    const build = () => {
      for (const s of studies) s.series.remove();
      studies = [];
      const p = onBackground(readPalette(el), background);
      candles.setColors(candleLook(chartType, candleStyle, p));
      const closes = (bars: Bar[]) => bars.map((b) => b.close);

      /** One line (or row of columns, or dots) of an indicator. */
      const add = (
        at: number,
        color: string,
        title: string,
        data: Study["data"],
        look: Look = {},
      ) => {
        const series = chart.addStudy(
          { kind: "line", width: 2, dash: "solid", levels: [], ...look, color, title },
          at,
        );
        studies.push({ series, data });
      };
      const line = (
        at: number,
        color: string,
        title: string,
        data: (bars: Bar[]) => Series,
        look?: Look,
      ) => add(at, color, title, (bars) => points(bars, data(bars)), look);
      const thin = { width: 1 };
      /** Dashed guide lines (70 / 30, +100 / −100...) in an indicator's pane. */
      const guides = (...levels: [number, string][]) => ({
        levels: levels.map(([price, title]) => ({ price, title, color: withAlpha(p.muted, 0.7) })),
      });
      const band = (
        at: number,
        color: string,
        calc: (bars: Bar[]) => { upper: Series; mid: Series; lower: Series },
      ) => {
        for (const part of ["upper", "mid", "lower"] as const)
          line(at, withAlpha(color, part === "mid" ? 0.9 : 0.7), "", (bars) => calc(bars)[part], {
            width: 1,
            dash: part === "mid" ? "dashed" : "solid",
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
            add(at, c, title, (bars) => {
              const st = supertrend(bars, pr.period, pr.mult);
              return bars.map((b, i) =>
                st.line[i] === null || (i > 0 && st.up[i] !== st.up[i - 1])
                  ? { time: b.time }
                  : { time: b.time, value: st.line[i]! },
              );
            });
            return;
          case "psar":
            line(at, c, title, (bars) => psar(bars, pr.step, pr.max), { kind: "circles" });
            return;
          case "ichimoku": {
            const calc = (bars: Bar[]) => ichimoku(bars, pr.conv, pr.base, pr.spanB, pr.shift);
            line(at, c, "", (bars) => calc(bars).tenkan, thin);
            line(at, "#ff6d00", "", (bars) => calc(bars).kijun, thin);
            line(at, withAlpha("#00acc1", 0.8), "", (bars) => calc(bars).spanA, thin);
            line(at, withAlpha("#7e57c2", 0.8), "", (bars) => calc(bars).spanB, thin);
            line(at, withAlpha(p.muted, 0.8), "", (bars) => calc(bars).lagging, thin);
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
                { kind: "step", width: 1, dash: k === "p" ? "solid" : "dashed" },
              );
            return;
          }
          case "rsi":
            line(
              at,
              c,
              title,
              (bars) => rsi(closes(bars), pr.period),
              guides([70, "Overbought"], [30, "Oversold"]),
            );
            if (pr.ma > 0)
              line(
                at,
                "#f9a825",
                `MA ${pr.ma}`,
                (bars) => smaSeries(rsi(closes(bars), pr.period), pr.ma),
                thin,
              );
            return;
          case "macd": {
            const calc = (bars: Bar[]) => macd(closes(bars), pr.fast, pr.slow, pr.signal);
            // The histogram is drawn first so the lines sit on top of it.
            add(
              at,
              c,
              "",
              (bars) => {
                const h = calc(bars).hist;
                return bars.map((b, i) => {
                  const v = h[i];
                  if (v === null) return { time: b.time };
                  const grow = Math.abs(v) >= Math.abs(h[i - 1] ?? 0);
                  const base = v >= 0 ? p.profit : p.loss;
                  return { time: b.time, value: v, color: withAlpha(base, grow ? 0.75 : 0.35) };
                });
              },
              { kind: "columns" },
            );
            line(at, c, title, (bars) => calc(bars).line);
            line(at, "#ff6d00", "Signal", (bars) => calc(bars).signal, thin);
            return;
          }
          case "stoch": {
            const calc = (bars: Bar[]) => stochastic(bars, pr.k, pr.smooth, pr.d);
            line(
              at,
              c,
              title,
              (bars) => calc(bars).k,
              guides([80, "Overbought"], [20, "Oversold"]),
            );
            line(at, "#ff6d00", "%D", (bars) => calc(bars).d, thin);
            return;
          }
          case "cci":
            line(
              at,
              c,
              title,
              (bars) => cci(bars, pr.period),
              guides([100, "+100"], [-100, "−100"]),
            );
            return;
          case "williams":
            line(
              at,
              c,
              title,
              (bars) => williamsR(bars, pr.period),
              guides([-20, "Overbought"], [-80, "Oversold"]),
            );
            return;
          case "roc":
            line(at, c, title, (bars) => roc(closes(bars), pr.period), guides([0, ""]));
            return;
          case "adx": {
            const calc = (bars: Bar[]) => adx(bars, pr.period);
            line(at, c, title, (bars) => calc(bars).adx, guides([25, "Trending"]));
            line(at, "#2962ff", "+DI", (bars) => calc(bars).plus, thin);
            line(at, "#e91e63", "−DI", (bars) => calc(bars).minus, thin);
            return;
          }
          case "atr":
            line(at, c, title, (bars) => atr(bars, pr.period));
            return;
          case "obv":
            line(at, c, title, (bars) => obv(timed(bars)));
            return;
        }
      };

      // ---- The shape the price is drawn in ----
      chart.setPriceLook(
        chartType === "heikin"
          ? { style: "heikinashi", ...candleColors(candleStyle, p) }
          : chartType === "bars"
            ? {
                style: "bars",
                upColor: candleStyle === "color" ? p.profit : p.foreground,
                downColor: candleStyle === "color" ? p.loss : p.muted,
              }
            : chartType === "line"
              ? { style: "line", color: p.brand }
              : // Whiteboard: the price is still there (it sets the scale and times)
                // but drawn invisible, so only your drawings show.
                chartType === "whiteboard"
                ? { style: "line", color: CLEAR }
                : chartType === "area"
                  ? {
                      style: "area",
                      lineColor: p.brand,
                      topColor: withAlpha(p.brand, 0.35),
                      bottomColor: withAlpha(p.brand, 0.02),
                    }
                  : { style: "candles" },
      );

      // On the whiteboard the price is hidden, so its label and its indicators are too
      // (they're kept, and come back when you switch to candles again).
      const board = chartType === "whiteboard";
      chart.showLastPrice(!board);

      // ---- Indicators: on the price, or each in its own pane underneath ----
      let pane = 1;
      for (const ind of list) {
        if (ind.hidden || board) continue;
        const own = INDICATORS[ind.type].pane === "own";
        drawIndicator(ind, own ? pane++ : 0);
      }
      sync();
    };

    let frame = 0;
    const sync = () => {
      const bars = candles.data();
      for (const s of studies) s.series.setData(s.data(bars));
    };
    const onData = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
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
      if (chartRef.current === chart) for (const s of studies) s.series.remove();
    };
  }, [
    chartRef,
    candlesRef,
    volumeRef,
    containerRef,
    chartGen,
    chartType,
    candleStyle,
    background,
    key,
  ]);
}
