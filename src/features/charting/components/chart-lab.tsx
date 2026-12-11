"use client";
/**
 * The hidden Vela test page (/chart-lab, linked from nowhere). It proves the
 * new chart on Jaguar's own live prices before the Trade page changes.
 * The charts here never touch your trades, drawings or settings. The checkbox
 * switches the Trade page to the new chart, on this device only.
 */
import type { Vela } from "@luxalgo/vela";
import { useCallback, useEffect, useRef, useState } from "react";
import { setTheme, useIsDark } from "@/components/theme/theme-toggle";
import { getLiveTick } from "@/features/market/live-store";
import { MARKETS, TRADE_INTERVALS } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import { useChartEnginePref } from "../engine-pref";
import { liveFeedCount } from "../live-candles";
import { PREMIUM_DISCOUNT } from "../premium-discount";
import { VelaChart } from "./vela-chart";

const INTERVALS = ["5s", "1m", "5m", "7m", "15m", "1h", "4h", "1d", "3M"];
const label = (v: string) => TRADE_INTERVALS.find((i) => i.value === v)?.label ?? v;

const button = (on = false) =>
  cn(
    "h-8 rounded-md px-2.5 text-[13px] font-medium transition-colors",
    on ? "bg-brand text-white" : "bg-surface-raised text-foreground hover:bg-border",
  );

type Memory = { usedJSHeapSize: number };

export function ChartLab() {
  const dark = useIsDark();
  const [engine, setEngine] = useChartEnginePref();
  const onTrade = engine === "vela";
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setIntervalValue] = useState("1h");
  const [count, setCount] = useState(1);
  const [stop, setStop] = useState<{ symbol: string; price: number } | null>(null);
  const [stats, setStats] = useState("");
  const chartRef = useRef<Vela | null>(null);
  const onReady = useCallback((c: Vela | null) => {
    chartRef.current = c;
    // Only on this test page: lets the checks read the chart.
    (window as unknown as { velaLab?: Vela | null }).velaLab = c;
  }, []);

  useEffect(() => {
    let frames = 0;
    let raf = requestAnimationFrame(function tick() {
      frames++;
      raf = requestAnimationFrame(tick);
    });
    const timer = window.setInterval(() => {
      const memory = (performance as unknown as { memory?: Memory }).memory;
      const mb = memory ? `${Math.round(memory.usedJSHeapSize / 1e6)} MB · ` : "";
      setStats(`${mb}${Math.round(frames / 2)} fps · ${liveFeedCount()} candle feeds`);
      frames = 0;
    }, 2000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, []);

  function addStop() {
    const price = chartRef.current?.renderer.dataWindowReadout() && getLiveTick(symbol)?.price;
    const range = chartRef.current?.getVisibleRange();
    if (!price && !range) return;
    if (price) setStop({ symbol, price: price * 0.998 });
  }

  /** The case that fails today: a premium & discount box lying over a trend line. */
  function addDrawings() {
    const chart = chartRef.current;
    const range = chart?.getVisibleRange();
    const price = getLiveTick(symbol)?.price;
    if (!chart || !range || !price) return;
    const at = (f: number) => Math.round(range.from + (range.to - range.from) * f);
    chart.drawings.add("trendline", {
      anchors: [
        { time: at(0.5), price: price * 0.99 },
        { time: at(0.8), price: price * 1.005 },
      ],
    });
    chart.drawings.add(PREMIUM_DISCOUNT, {
      anchors: [
        { time: at(0.4), price: price * 1.015 },
        { time: at(0.9), price: price * 0.985 },
      ],
    });
    chart.drawings.select(null);
  }

  return (
    <div className="flex h-dvh flex-col">
      <div className="border-border flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <h1 className="mr-2 text-[14px] font-semibold">New chart test</h1>
        <select
          aria-label="Market"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="bg-surface-raised h-8 rounded-md px-2 text-[13px]"
        >
          {MARKETS.map((m) => (
            <option key={m.symbol} value={m.symbol}>
              {m.displayName}
            </option>
          ))}
        </select>
        <div className="flex gap-1" role="group" aria-label="Timeframe">
          {INTERVALS.map((v) => (
            <button key={v} className={button(v === interval)} onClick={() => setIntervalValue(v)}>
              {label(v)}
            </button>
          ))}
        </div>
        <button className={button()} onClick={addStop}>
          Add a stop
        </button>
        <button className={button()} onClick={addDrawings}>
          Add test drawings
        </button>
        <div className="flex gap-1" role="group" aria-label="Number of charts">
          {[1, 2, 4].map((n) => (
            <button key={n} className={button(n === count)} onClick={() => setCount(n)}>
              {n} {n === 1 ? "chart" : "charts"}
            </button>
          ))}
        </div>
        <button className={button()} onClick={() => setTheme(!dark)}>
          {dark ? "Light" : "Dark"}
        </button>
        <label className="flex h-8 items-center gap-2 px-1 text-[13px]">
          <input
            type="checkbox"
            checked={onTrade}
            onChange={(e) => setEngine(e.target.checked ? "vela" : "classic")}
          />
          Use this chart on the Trade page (this device only)
        </label>
        <span className="text-muted tabular ml-auto text-[12px]">{stats}</span>
      </div>
      <div
        className={cn(
          "bg-border grid min-h-0 flex-1 gap-px",
          count > 1 && "grid-cols-2",
          count > 2 && "grid-rows-2",
        )}
      >
        {Array.from({ length: count }, (_, i) => (
          <VelaChart
            key={i}
            symbol={symbol}
            interval={i === 0 ? interval : ["5m", "15m", "4h"][i - 1]}
            onReady={i === 0 ? onReady : undefined}
            stop={
              i === 0 && stop?.symbol === symbol
                ? { price: stop.price, onMove: (price) => setStop({ symbol, price }) }
                : undefined
            }
          />
        ))}
      </div>
    </div>
  );
}
