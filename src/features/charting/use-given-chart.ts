"use client";
/**
 * A small chart of past candles, revealed up to a point: Hunt's moments and
 * the journal's trade replay. Give it the candles and how many may be seen;
 * it builds the chart, adds candles as more are revealed, and shows the
 * drawings read-only.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { candleColors } from "@/features/trade/components/candle-style";
import type { Drawing } from "@/features/trade/drawings-store";
import type { VelaBar } from "./bars";
import type { LogicalRange } from "./chart-api";
import { readPalette } from "./chart-palette";
import { nextBars, type Revealed } from "./given-bars";
import { toDocs } from "./vela-drawings";
import type { VelaEngine } from "./vela-engine";

export function useGivenChart(
  boxRef: RefObject<HTMLDivElement | null>,
  {
    symbol,
    interval,
    bars,
    shown,
    view,
    drawings,
    hideDrawings = false,
  }: {
    symbol: string;
    interval: string;
    bars: readonly VelaBar[] | null;
    /** How many of `bars` may be seen. */
    shown: number;
    /** What to show after a (re)start, in candle numbers; null keeps the view. */
    view: (shown: number, first: boolean) => LogicalRange | null;
    drawings?: Drawing[];
    hideDrawings?: boolean;
  },
) {
  const [engine, setEngine] = useState<VelaEngine | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const drawn = useRef<Revealed | null>(null);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    let gone = false;
    let made: VelaEngine | null = null;
    import("./vela-engine")
      .then(({ createVelaEngine }) =>
        gone
          ? null
          : createVelaEngine(el, { symbol, interval: "1h" }, { given: true, small: true }),
      )
      .then((e) => {
        if (!e) return;
        if (gone) return e.destroy();
        made = e;
        drawn.current = null;
        e.drawings.set({ magnet: false, keep: false, locked: true });
        setStatus("loading");
        setEngine(e);
      })
      .catch((error: unknown) => {
        console.error("[chart] didn't start:", error);
        if (!gone) setStatus("error");
      });
    return () => {
      gone = true;
      setEngine(null);
      made?.destroy();
    };
  }, [boxRef, symbol]);

  // ---- Candle colours, in light and dark ----
  useEffect(() => {
    const el = boxRef.current;
    if (!engine || !el) return;
    const paint = () => engine.candles.setColors(candleColors("color", readPalette(el)));
    paint();
    const watch = new MutationObserver(paint);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, [engine, boxRef]);

  // ---- The candles that may be seen ----
  useEffect(() => {
    if (!engine || !bars?.length) return;
    const n = Math.max(1, Math.min(shown, bars.length));
    const key = `${symbol}|${interval}`;
    const first = drawn.current?.key !== key;
    const more = nextBars(drawn.current, key, bars, n);
    drawn.current = { key, bars, shown: n };
    if (more) return more.forEach((b) => engine.addBar(b));
    const ts = engine.chart.timeScale();
    const before = ts.getVisibleLogicalRange();
    let gone = false;
    void engine.setBars(bars.slice(0, n), interval).then((ok) => {
      if (!ok || gone) return;
      const next = viewRef.current(n, first) ?? before;
      if (next) ts.setVisibleLogicalRange(next);
      setStatus("ready");
    });
    return () => {
      gone = true;
    };
  }, [engine, symbol, interval, bars, shown]);

  // The list may be a new copy each time the page renders: compare what's in it.
  const docs = JSON.stringify(toDocs(drawings ?? [], hideDrawings));
  useEffect(() => {
    engine?.drawings.show(JSON.parse(docs));
  }, [engine, docs]);

  /** For our own drawing layer on top. */
  const getApis = useCallback(
    () => (engine ? { chart: engine.chart, series: engine.candles, volume: engine.volume } : null),
    [engine],
  );
  return { engine, status, getApis };
}
