"use client";
/**
 * The Trade page's main chart: TradingView's open-source Lightweight Charts.
 *
 *   ┌ BTC/USD  64,123.45  +1.25%                 1m 5m 15m 1H 4H 1D ┐
 *   │ candles + volume, crosshair, price scale, scroll + zoom         │
 *   └──────────────────────────────────────────────────────────────────┘
 *
 * Data: history from Binance's public REST API, then the kline WebSocket for
 * live updates (the open candle moves with every trade; a new one starts when
 * the period rolls over). Switching symbol or timeframe reloads both.
 *
 * Theme: the canvas can't read CSS variables, so we read our tokens with
 * getComputedStyle and re-apply them whenever <html class> changes (dark/light).
 *
 * Licence: Lightweight Charts is Apache-2.0 and asks for attribution, which
 * its small TradingView logo (bottom-left, `attributionLogo`) provides. Keep it.
 */
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  LineStyle,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { formatPercent, formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLiveTick } from "@/features/market/live-store";
import {
  BINANCE_REST_URL,
  BINANCE_WS_SINGLE_URL,
  CHART_INTERVALS,
  type ChartInterval,
} from "@/features/market/symbols";

/** Candles of history to load. Plenty to scroll back through, still one request. */
const HISTORY = 500;
/** Candles visible when a chart (re)loads; the rest is a scroll away. */
const VISIBLE = 120;

type KlineRow = [number, string, string, string, string, string, ...unknown[]];
type KlineMessage = { k: { t: number; o: string; h: string; l: string; c: string; v: string } };

/** "#16a34a" + 0.4 -> "rgba(22, 163, 74, 0.4)" (the canvas needs real colours). */
function withAlpha(hex: string, alpha: number) {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Our design tokens, resolved to real colour values for the canvas. */
function readPalette(el: HTMLElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    surface: v("--color-surface"),
    foreground: v("--color-foreground"),
    muted: v("--color-muted"),
    border: v("--color-border"),
    profit: v("--color-profit"),
    loss: v("--color-loss"),
  };
}

export function TradeChart({
  symbol,
  displayName,
  interval,
  onIntervalChange,
  levels,
}: {
  symbol: string; // e.g. "BTCUSDT"
  displayName: string; // e.g. "BTC/USD"
  interval: ChartInterval;
  onIntervalChange: (interval: ChartInterval) => void;
  /** Order ticket levels drawn as horizontal lines (entry only for limit/stop orders). */
  levels?: { entry?: number; stopLoss?: number; takeProfit?: number };
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const tick = useLiveTick(symbol);

  // ---- Create the chart once; keep its colours in sync with the theme ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: true, // follows the container's size (ResizeObserver)
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
    });
    const candles = chart.addSeries(CandlestickSeries, { borderVisible: false });
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "", // its own overlay scale...
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); // ...in the bottom 18%

    const applyTheme = () => {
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
      candles.applyOptions({
        upColor: p.profit,
        downColor: p.loss,
        wickUpColor: p.profit,
        wickDownColor: p.loss,
      });
    };
    applyTheme();
    const observer = new MutationObserver(applyTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    chartRef.current = chart;
    candlesRef.current = candles;
    volumeRef.current = volume;
    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = candlesRef.current = volumeRef.current = null;
    };
  }, []);

  // ---- Load history, then stream live candles, for the current symbol + timeframe ----
  useEffect(() => {
    const chart = chartRef.current;
    const candles = candlesRef.current;
    const volume = volumeRef.current;
    if (!chart || !candles || !volume) return;

    let cancelled = false;
    let lastTime = 0; // newest candle on the chart (ms); older WS messages are ignored
    let socket: WebSocket | null = null;
    const controller = new AbortController();
    setStatus("loading");

    const toBar = (t: number, o: string, h: string, l: string, c: string) => ({
      time: (t / 1000) as UTCTimestamp,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
    });
    // Volume bars tinted by direction, but faint: price is the star.
    const palette = readPalette(containerRef.current!);
    const toVolume = (t: number, o: string, c: string, v: string) => ({
      time: (t / 1000) as UTCTimestamp,
      value: Number(v),
      color: withAlpha(Number(c) >= Number(o) ? palette.profit : palette.loss, 0.35),
    });

    fetch(`${BINANCE_REST_URL}/klines?symbol=${symbol}&interval=${interval}&limit=${HISTORY}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Binance responded ${res.status}`);
        return res.json() as Promise<KlineRow[]>;
      })
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const decimals = priceDecimals(Number(rows.at(-1)![4]));
        candles.applyOptions({
          priceFormat: { type: "price", precision: decimals, minMove: 1 / 10 ** decimals },
        });
        candles.setData(rows.map(([t, o, h, l, c]) => toBar(t, o, h, l, c)));
        volume.setData(rows.map(([t, o, , , c, v]) => toVolume(t, o, c, v)));
        lastTime = rows.at(-1)![0];
        chart
          .timeScale()
          .setVisibleLogicalRange({ from: rows.length - VISIBLE, to: rows.length + 4 });
        setStatus("ready");

        // Live updates start once history is on the chart.
        socket = new WebSocket(
          `${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@kline_${interval}`,
        );
        socket.onmessage = (event) => {
          const { k } = JSON.parse(event.data) as KlineMessage;
          if (cancelled || k.t < lastTime) return;
          lastTime = k.t;
          candles.update(toBar(k.t, k.o, k.h, k.l, k.c));
          volume.update(toVolume(k.t, k.o, k.c, k.v));
        };
      })
      .catch((error: unknown) => {
        if (!cancelled && (error as Error).name !== "AbortError") setStatus("error");
      });

    return () => {
      cancelled = true;
      controller.abort();
      socket?.close();
    };
  }, [symbol, interval]);

  // ---- Ticket lines: entry (dashed), stop loss (red), take profit (green) ----
  const entryLevel = levels?.entry;
  const stopLevel = levels?.stopLoss;
  const targetLevel = levels?.takeProfit;
  useEffect(() => {
    const candles = candlesRef.current;
    const el = containerRef.current;
    if (!candles || !el) return;

    const drawn: IPriceLine[] = [];
    const draw = () => {
      drawn.splice(0).forEach((line) => candles.removePriceLine(line));
      const p = readPalette(el);
      const add = (price: number | undefined, title: string, color: string, dashed = false) => {
        if (price === undefined || !(price > 0)) return;
        drawn.push(
          candles.createPriceLine({
            price,
            title,
            color,
            lineWidth: 1,
            lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
            axisLabelVisible: true,
          }),
        );
      };
      add(entryLevel, "Entry", p.foreground, true);
      add(stopLevel, "SL", p.loss);
      add(targetLevel, "TP", p.profit);
    };
    draw();
    // Redraw in the new theme's colours when light/dark changes.
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      drawn.forEach((line) => candles.removePriceLine(line));
    };
  }, [entryLevel, stopLevel, targetLevel]);

  const change = tick?.changePercent24h ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---- Toolbar ---- */}
      <div className="border-border flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold">{displayName}</span>
          {tick && (
            <>
              <span className="tabular text-sm">{formatQuote(tick.price)}</span>
              <span className={cn("tabular text-xs", change >= 0 ? "text-profit" : "text-loss")}>
                {formatPercent(change)}
              </span>
            </>
          )}
        </div>
        <div
          role="group"
          aria-label="Chart timeframe"
          className="no-scrollbar -mx-1 flex overflow-x-auto sm:ml-auto"
        >
          {CHART_INTERVALS.map((i) => (
            <button
              key={i.value}
              type="button"
              onClick={() => onIntervalChange(i.value)}
              aria-pressed={i.value === interval}
              className={cn(
                "h-8 min-w-9 rounded-md px-2 text-sm font-medium transition-colors",
                i.value === interval
                  ? "bg-foreground/10 text-foreground"
                  : "text-muted hover:text-foreground hover:bg-foreground/5",
              )}
            >
              {i.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---- Chart canvas ---- */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="absolute inset-0" />
        {status !== "ready" && (
          <div className="bg-surface/70 text-muted absolute inset-0 grid place-items-center text-sm">
            {status === "loading"
              ? "Loading chart…"
              : "Couldn't load the chart. Check your connection."}
          </div>
        )}
      </div>
    </div>
  );
}
