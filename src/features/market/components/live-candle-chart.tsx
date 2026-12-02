"use client";
/**
 * Live candlestick chart with a timeframe switcher. CLIENT Component.
 *
 * "Server first, then live":
 *   1. The server renders it with `initialCandles` (real data, instant paint).
 *   2. In the browser it subscribes to Binance's kline WebSocket for the
 *      selected timeframe: the newest candle updates as trades happen, and a
 *      new candle is appended when the period rolls over.
 *   3. Clicking a timeframe (1m ... 1D) loads that history from Binance's
 *      public REST API and switches the live stream to match.
 *
 * Drawing is reused from <CandlestickChart /> (a pure SVG component), so the
 * static and live charts look identical.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  BINANCE_REST_URL,
  BINANCE_WS_SINGLE_URL,
  CHART_INTERVALS,
  type ChartInterval,
} from "../symbols";
import type { Candle } from "../types";
import { CandlestickChart, CHART_HEIGHT, CHART_WIDTH } from "./candlestick-chart";

/** How many candles to keep on screen. */
const CANDLE_COUNT = 96;

/** Binance kline stream message (only the fields we use). */
type KlineMessage = {
  k: { t: number; o: string; h: string; l: string; c: string; v: string };
};

const price = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: n < 10 ? 4 : 2,
    maximumFractionDigits: n < 10 ? 4 : 2,
  });

export function LiveCandleChart({
  symbol,
  name,
  initialInterval,
  initialCandles,
  compact = false,
}: {
  symbol: string; // e.g. "BTCUSDT"
  name: string; // e.g. "Bitcoin / TetherUS"
  initialInterval: ChartInterval;
  initialCandles: Candle[];
  /** Phone layout: big live price on top, fewer candles, readable labels. */
  compact?: boolean;
}) {
  const [interval, setTimeframe] = useState<ChartInterval>(initialInterval);
  const [candles, setCandles] = useState(initialCandles);
  const [loading, setLoading] = useState(false);

  // ---- Load history when the timeframe changes (skip the server-rendered one) ----
  useEffect(() => {
    if (interval === initialInterval) return;
    const controller = new AbortController(); // cancel if the user clicks again quickly

    fetch(
      `${BINANCE_REST_URL}/klines?symbol=${symbol}&interval=${interval}&limit=${CANDLE_COUNT}`,
      {
        signal: controller.signal,
      },
    )
      .then((res) => res.json())
      .then((rows: [number, string, string, string, string, string][]) => {
        setCandles(
          rows.map(([time, open, high, low, close, volume]) => ({
            time,
            open: Number(open),
            high: Number(high),
            low: Number(low),
            close: Number(close),
            volume: Number(volume),
          })),
        );
        setLoading(false);
      })
      .catch(() => {
        /* aborted or offline: keep showing the previous candles */
      });

    return () => controller.abort();
  }, [interval, initialInterval, symbol]);

  // ---- Live updates for the selected timeframe ----
  useEffect(() => {
    const socket = new WebSocket(
      `${BINANCE_WS_SINGLE_URL}/${symbol.toLowerCase()}@kline_${interval}`,
    );

    socket.onmessage = (event) => {
      const { k } = JSON.parse(event.data) as KlineMessage;
      const candle: Candle = {
        time: k.t,
        open: Number(k.o),
        high: Number(k.h),
        low: Number(k.l),
        close: Number(k.c),
        volume: Number(k.v),
      };

      setCandles((prev) => {
        const last = prev.at(-1);
        if (!last || candle.time < last.time) return prev; // stale message from old timeframe
        if (candle.time === last.time) return [...prev.slice(0, -1), candle]; // same period: update
        return [...prev.slice(1), candle]; // new period: append, drop the oldest
      });
    };

    return () => socket.close();
  }, [interval, symbol]);

  const selectInterval = (value: ChartInterval) => {
    if (value === interval) return;
    setLoading(value !== initialInterval);
    if (value === initialInterval) setCandles(initialCandles);
    setTimeframe(value);
  };

  const last = candles.at(-1);
  const label = CHART_INTERVALS.find((i) => i.value === interval)?.label;

  const timeframeButtons = (
    <div className="flex gap-[0.15em]" role="group" aria-label="Chart timeframe">
      {CHART_INTERVALS.map((i) => (
        <button
          key={i.value}
          type="button"
          onClick={() => selectInterval(i.value)}
          aria-pressed={i.value === interval}
          className={cn(
            "rounded-[0.3em] px-[0.45em] py-[0.05em] transition-colors",
            compact && "flex-1 py-[0.35em]", // bigger tap targets on phones
            i.value === interval
              ? "bg-white/15 text-white"
              : "text-white/50 hover:bg-white/10 hover:text-white",
          )}
        >
          {i.label}
        </button>
      ))}
    </div>
  );

  // ---------- Phone layout ----------
  if (compact) {
    const first = candles[0];
    const change = last && first ? ((last.close - first.open) / first.open) * 100 : 0;
    // Fewer candles on a narrow screen, so each one is wide enough to see.
    const visible = candles.slice(-40);

    return (
      <div className="flex h-full min-h-0 flex-col">
        {last && (
          <div className="px-[1em] pt-[0.4em]">
            <div className="text-[0.85em] text-white/50">
              {name} · {label}
            </div>
            <div className="tabular mt-[0.1em] flex items-baseline gap-[0.5em]">
              <span className="text-[1.9em] leading-tight font-semibold">{price(last.close)}</span>
              <span className={cn("font-medium", change >= 0 ? "text-profit" : "text-loss")}>
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            </div>
          </div>
        )}
        <div className="px-[0.8em] pt-[0.6em]">{timeframeButtons}</div>
        <div className="min-h-0 flex-1 px-[0.4em] pt-[0.4em]">
          <div
            className={cn("w-full transition-opacity", loading && "opacity-40")}
            style={{ aspectRatio: "360 / 250" }}
          >
            {visible.length > 0 && <CandlestickChart candles={visible} width={360} height={250} />}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Desktop layout ----------
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Legend: name, timeframe switcher and OHLC of the newest candle */}
      <div className="tabular flex flex-wrap items-center gap-x-[0.9em] gap-y-[0.2em] px-[0.9em] pt-[0.6em] text-[0.92em]">
        <span className="font-semibold">
          {name} · {label} · Binance
        </span>
        {timeframeButtons}
        {last && (
          <span className="flex gap-[0.8em] text-white/50">
            <span>
              O <span className="text-white/85">{price(last.open)}</span>
            </span>
            <span>
              H <span className="text-white/85">{price(last.high)}</span>
            </span>
            <span>
              L <span className="text-white/85">{price(last.low)}</span>
            </span>
            <span>
              C{" "}
              <span className={last.close >= last.open ? "text-profit" : "text-loss"}>
                {price(last.close)}
              </span>
            </span>
          </span>
        )}
      </div>

      {/* Chart (keeps its aspect ratio so text never stretches) */}
      <div className="min-h-0 flex-1 p-[0.6em] pr-0">
        <div
          className={cn("h-full max-w-full transition-opacity", loading && "opacity-40")}
          style={{ aspectRatio: `${CHART_WIDTH} / ${CHART_HEIGHT}` }}
        >
          {candles.length > 0 && <CandlestickChart candles={candles} />}
        </div>
      </div>
    </div>
  );
}
