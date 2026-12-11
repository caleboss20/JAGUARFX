"use client";
/**
 * The Vela chart inside Jaguar (phase 2: used by the hidden test page only).
 *
 * Vela draws the candles and the drawings; everything around them is ours.
 * Vela loads only when this component appears, so other pages don't pay for
 * its download. Each new chart setting goes through setMarket, so drawings
 * and zoom tools survive a change of market or timeframe.
 */
import type { Vela } from "@luxalgo/vela";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isForex } from "@/features/market/symbols";
import { formatQuote } from "@/lib/format";
import { FRAME_ATTR, FRAME_LAYER, onChartFrame, type ChartFrame } from "../frame-layer";
import { createJaguarProvider } from "../jaguar-provider";
import { premiumDiscount } from "../premium-discount";
import { jaguarTheme } from "../vela-theme";

const HISTORY = 500;
/** Scrolling back loads this many more at a time, up to MOST_HISTORY. */
const MORE = 1000;
const MOST_HISTORY = 10_000;

export type StopLine = { price: number; onMove: (price: number) => void };

export function VelaChart({
  symbol,
  interval,
  stop,
  onReady,
}: {
  symbol: string;
  interval: string;
  /** A draggable stop line. */
  stop?: StopLine;
  onReady?: (chart: Vela | null) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef<ChartFrame | null>(null);
  const dragRef = useRef<number | null>(null);
  const stopRef = useRef(stop);
  const placeRef = useRef<() => void>(() => {});
  const [chart, setChart] = useState<Vela | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const first = useRef({ symbol, interval, onReady });

  // Builds the chart once; market changes are the next effect's job.
  useEffect(() => {
    const box = boxRef.current;
    const host = hostRef.current;
    if (!box || !host) return;
    let gone = false;
    let built: Vela | null = null;
    let tidy = () => {};
    const { onReady: ready } = first.current;
    void (async () => {
      const [vela, plugin] = await Promise.all([
        import("@luxalgo/vela"),
        import("@luxalgo/vela/plugin"),
      ]);
      if (gone) return;
      plugin.registerRendererLayer(FRAME_LAYER);
      plugin.defineDrawing(premiumDiscount);
      const offFrame = onChartFrame(box, (f) => {
        frameRef.current = f;
        placeRef.current();
      });
      const theme = () => jaguarTheme(vela.createTheme, box);
      const c = new vela.Vela(host, {
        symbol: first.current.symbol,
        timeframe: first.current.interval,
        bars: HISTORY,
        live: true,
        volume: false, // added below, for crypto only
        theme: theme(),
      });
      built = c;
      c.renderer.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
      const offs = [
        c.on("load:start", () => setStatus("loading")),
        c.on("load:end", ({ bars }) => setStatus(bars ? "ready" : "error")),
      ];
      c.data.registerProvider("jaguar", createJaguarProvider());
      // Light and dark follow the app.
      const watch = new MutationObserver(() => c.setTheme(theme()));
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      const size = new ResizeObserver(() => c.resize());
      size.observe(host);
      tidy = () => {
        offs.forEach((off) => off());
        offFrame();
        watch.disconnect();
        size.disconnect();
      };
      setChart(c);
      ready?.(c);
    })().catch((error: unknown) => {
      console.error("[chart] Vela didn't start:", error);
      if (!gone) setStatus("error");
    });
    return () => {
      gone = true;
      tidy();
      built?.destroy();
      frameRef.current = null;
      setChart(null);
      ready?.(null);
    };
  }, []);

  useEffect(() => {
    if (!chart) return;
    if (chart.market.symbol === symbol && chart.market.timeframe === interval) return;
    void chart.setMarket({ symbol, timeframe: interval, bars: HISTORY });
  }, [chart, symbol, interval]);

  // Scrolling back to the first candle loads older ones (Vela doesn't by itself).
  useEffect(() => {
    if (!chart) return;
    let oldest: number | null = null;
    let atStart = false; // nothing older exists
    let busy = false; // one load at a time, until it has really finished
    const check = () => {
      const view = chart.getVisibleRange();
      const bars = chart.market.bars ?? HISTORY;
      if (!view || busy || atStart || oldest === null || bars >= MOST_HISTORY) return;
      // Half a screen early, so you rarely see the end.
      if (view.from > oldest + (view.to - view.from) / 2) return;
      busy = true;
      void chart.setMarket({ bars: Math.min(bars + MORE, MOST_HISTORY) });
    };
    const offs = [
      chart.on("load:start", () => {
        oldest = null;
        atStart = false;
        busy = false;
      }),
      chart.on("history:complete", ({ reason, oldestTime }) => {
        busy = false;
        // The same first candle after asking for more: that was all of it.
        // (A failed load may be tried again on the next scroll.)
        if (reason !== "aborted")
          atStart = reason === "genesis" || (oldest !== null && oldestTime === oldest);
        oldest = oldestTime;
      }),
      chart.on("viewport:changed", check),
    ];
    return () => offs.forEach((off) => off());
  }, [chart]);

  // Forex has no real volume, so the strip is for crypto only.
  const hasVolume = !isForex(symbol);
  useEffect(() => {
    if (!chart || !hasVolume) return;
    const volume = chart.addNativeIndicator("volume");
    return () => volume?.remove();
  }, [chart, hasVolume]);

  // The stop line is moved directly, not through React: it follows every frame.
  useEffect(() => {
    stopRef.current = stop;
    placeRef.current = () => {
      const line = lineRef.current;
      const f = frameRef.current;
      const price = dragRef.current ?? stopRef.current?.price;
      if (!line) return;
      const y = f && price ? f.yOf(price) : NaN;
      const shown = !!f && Number.isFinite(y) && y >= f.top && y <= f.top + f.height;
      line.style.visibility = shown ? "visible" : "hidden";
      if (!shown || !f || !price) return;
      line.style.transform = `translate(${f.left}px, ${y}px)`;
      line.style.width = `${f.width}px`;
      if (tagRef.current) tagRef.current.textContent = `Stop ${formatQuote(price)}`;
    };
    placeRef.current();
  }, [stop]);

  function priceUnder(e: React.PointerEvent) {
    const f = frameRef.current;
    const box = boxRef.current;
    if (!f || !box) return null;
    const y = e.clientY - box.getBoundingClientRect().top;
    const price = f.priceAt(Math.min(Math.max(y, f.top), f.top + f.height));
    return Number.isFinite(price) && price > 0 ? price : null;
  }

  return (
    <div
      ref={boxRef}
      {...{ [FRAME_ATTR]: "" }}
      className="bg-surface relative h-full min-h-0 w-full overflow-hidden"
    >
      <div ref={hostRef} className="absolute inset-0" />
      {stop && (
        <div
          ref={lineRef}
          data-testid="stop-line"
          className="border-loss invisible absolute top-0 left-0 z-10 h-0 cursor-ns-resize touch-none border-t-2"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = stop.price;
          }}
          onPointerMove={(e) => {
            if (dragRef.current === null) return;
            const price = priceUnder(e);
            if (price === null) return;
            dragRef.current = price;
            placeRef.current();
          }}
          onPointerUp={() => {
            const price = dragRef.current;
            dragRef.current = null;
            if (price !== null && price !== stop.price) stop.onMove(price);
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            placeRef.current();
          }}
        >
          {/* Easier to grab than a 2px line */}
          <span className="absolute inset-x-0 -top-2 h-4" />
          <span
            ref={tagRef}
            className="bg-loss tabular absolute -top-2.5 right-2 rounded px-1.5 text-[11px] leading-5 font-medium text-white"
          />
        </div>
      )}
      {status !== "ready" && (
        <div className="text-muted pointer-events-none absolute inset-0 z-20 grid place-items-center text-[13px]">
          {status === "loading" ? (
            <Loader2 className="size-5 animate-spin" aria-label="Loading the chart" />
          ) : (
            "Couldn't load this chart. Check your connection, or pick another timeframe."
          )}
        </div>
      )}
    </div>
  );
}
