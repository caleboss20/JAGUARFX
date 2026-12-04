"use client";

/**
 * The backtest chart: past candles up to the replay point only (nothing after
 * it is on the page, so there's no peeking), with lines for each open trade's
 * entry, stop and target, and arrows where trades opened and closed.
 *
 * Click mode "stop": the next click on the chart sets the stop price.
 */
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import { candleColors } from "@/features/trade/components/candle-style";
import { readPalette, withAlpha } from "@/features/trade/components/trade-chart";
import type { Bar, BtOpen, BtTrade } from "../backtest-engine";

export function BacktestChart({
  bars,
  shown,
  open,
  trades,
  draft,
  onPickPrice,
}: {
  bars: Bar[];
  /** How many candles are revealed. */
  shown: number;
  open: BtOpen[];
  trades: BtTrade[];
  /** The order being set up: its stop and target shown dashed. */
  draft?: { stop?: number; target?: number };
  /** When set, a click on the chart passes that price here. */
  onPickPrice?: (price: number) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);
  const drawnRef = useRef({ first: -1, count: 0 });
  const pickRef = useRef(onPickPrice);
  useEffect(() => {
    pickRef.current = onPickPrice;
  }, [onPickPrice]);

  // Create the chart once.
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: { attributionLogo: false },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 8 },
    });
    const series = chart.addSeries(CandlestickSeries, { borderVisible: false });
    const theme = () => {
      const p = readPalette(el);
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: p.surface },
          textColor: p.muted,
          fontFamily: getComputedStyle(el).fontFamily,
        },
        grid: {
          vertLines: { color: withAlpha(p.foreground, 0.05) },
          horzLines: { color: withAlpha(p.foreground, 0.05) },
        },
        crosshair: {
          vertLine: { labelBackgroundColor: p.foreground },
          horzLine: { labelBackgroundColor: p.foreground },
        },
      });
      series.applyOptions(candleColors("color", p));
    };
    theme();
    const observer = new MutationObserver(theme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    chart.subscribeClick((param) => {
      if (!pickRef.current || !param.point) return;
      const price = series.coordinateToPrice(param.point.y);
      if (price !== null && price > 0) pickRef.current(price);
    });
    chartRef.current = chart;
    seriesRef.current = series;
    markersRef.current = createSeriesMarkers(series, []);
    return () => {
      observer.disconnect();
      chartRef.current = null;
      seriesRef.current = null;
      requestAnimationFrame(() => chart.remove());
    };
  }, []);

  // Candles: a new candle is added with update(); anything else redraws them all.
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || !bars.length) return;
    const first = bars[0].time;
    const d = drawnRef.current;
    const data = (b: Bar) => ({ ...b, time: b.time as UTCTimestamp });
    if (d.first === first && shown === d.count + 1 && d.count > 0) {
      series.update(data(bars[shown - 1]));
    } else {
      series.setData(bars.slice(0, shown).map(data));
      if (d.first !== first || d.count === 0)
        chart.timeScale().setVisibleLogicalRange({ from: shown - 120, to: shown + 8 });
    }
    drawnRef.current = { first, count: shown };
  }, [bars, shown]);

  // Lines for open trades and the order being set up; arrows for every trade.
  useEffect(() => {
    const series = seriesRef.current;
    const el = elRef.current;
    if (!series || !el) return;
    const p = readPalette(el);
    for (const l of linesRef.current) series.removePriceLine(l);
    const line = (price: number, color: string, title: string, dashed = false) =>
      series.createPriceLine({
        price,
        color,
        lineWidth: 1,
        lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
        axisLabelVisible: true,
        title,
      });
    const lines: IPriceLine[] = [];
    for (const t of open) {
      lines.push(line(t.entry, p.foreground, t.side === "buy" ? "Buy" : "Sell"));
      lines.push(line(t.stop, p.loss, "Stop"));
      if (t.target !== undefined) lines.push(line(t.target, p.profit, "Target"));
    }
    if (draft?.stop) lines.push(line(draft.stop, p.loss, "Your stop", true));
    if (draft?.target) lines.push(line(draft.target, p.profit, "Your target", true));
    linesRef.current = lines;

    const markers: SeriesMarker<Time>[] = [];
    for (const t of [...trades, ...open]) {
      markers.push({
        time: t.openedAt as UTCTimestamp,
        position: t.side === "buy" ? "belowBar" : "aboveBar",
        shape: t.side === "buy" ? "arrowUp" : "arrowDown",
        color: p.brand,
        text: t.side === "buy" ? "Buy" : "Sell",
      });
    }
    for (const t of trades)
      markers.push({
        time: t.closedAt as UTCTimestamp,
        position: "inBar",
        shape: "circle",
        color: t.pnl >= 0 ? p.profit : p.loss,
        text: `${t.r >= 0 ? "+" : ""}${t.r.toFixed(1)}R`,
      });
    markers.sort((a, b) => (a.time as number) - (b.time as number));
    markersRef.current?.setMarkers(markers);
  }, [open, trades, draft?.stop, draft?.target, shown]);

  return (
    <div
      ref={elRef}
      className="h-full w-full"
      style={{ cursor: onPickPrice ? "crosshair" : undefined }}
    />
  );
}
