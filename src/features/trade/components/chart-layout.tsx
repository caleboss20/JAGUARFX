"use client";
/**
 * Several charts in one window (TradingView's paid "multi-chart layouts",
 * up to 16 on its top plan; free on Jaguar). 1 to 8 charts for now (the
 * founder, 13 Dec 2026: 8 fit a laptop well; more come back once every
 * layout is polished). Each pane keeps
 * its own market and timeframe. Click a pane to make it the active one: the
 * market list, the order panel and the drawing tools follow the active pane.
 *
 * Browsers allow only about 16 fast (WebGL) chart canvases per page, so in
 * layouts of more than LIGHT_FROM charts the small ones draw with the plain
 * canvas instead (see `light` in trade-chart.tsx).
 */
import { LayoutGrid, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** The layouts on offer, by number of charts. */
export const CHART_COUNTS = [1, 2, 3, 4, 5, 6, 8] as const;
export type ChartCount = (typeof CHART_COUNTS)[number];
/**
 * The panes Jaguar remembers. Kept at 16 although layouts stop at 8 for now,
 * so a market set on a 9th to 16th pane isn't forgotten when bigger layouts return.
 */
export const MAX_CHARTS = 16;
/** Layouts with more charts than this draw the small charts the light way. */
export const LIGHT_FROM = 4;

/** Any saved number as a layout we offer: the biggest one that isn't larger. */
export function toChartCount(n: number): ChartCount {
  const safe = Number.isFinite(n) ? Math.round(n) : 1;
  return [...CHART_COUNTS].reverse().find((c) => c <= safe) ?? 1;
}

/** Grid template and how many cells (rows) the FIRST pane spans. */
const LAYOUTS: Record<ChartCount, { label: string; grid: string; firstSpan: string }> = {
  1: { label: "1 chart", grid: "grid-cols-1 grid-rows-1", firstSpan: "" },
  2: { label: "2 side by side", grid: "grid-cols-2 grid-rows-1", firstSpan: "" },
  3: { label: "1 big + 2 small", grid: "grid-cols-2 grid-rows-2", firstSpan: "row-span-2" },
  4: { label: "4 (2 × 2)", grid: "grid-cols-2 grid-rows-2", firstSpan: "" },
  5: { label: "1 big + 4 small", grid: "grid-cols-3 grid-rows-2", firstSpan: "row-span-2" },
  6: { label: "6 (3 × 2)", grid: "grid-cols-3 grid-rows-2", firstSpan: "" },
  8: { label: "8 (4 × 2)", grid: "grid-cols-4 grid-rows-2", firstSpan: "" },
};

export function layoutGrid(n: ChartCount) {
  return (LAYOUTS[n] ?? LAYOUTS[1]).grid;
}
export function paneSpan(n: ChartCount, index: number) {
  return index === 0 ? (LAYOUTS[n]?.firstSpan ?? "") : "";
}

/** Tiny picture of a layout, drawn with the same grid as the real one. */
function Diagram({ n, active }: { n: ChartCount; active: boolean }) {
  return (
    <span className={cn("grid h-6 w-8 gap-[2px]", LAYOUTS[n].grid)} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={cn(
            "rounded-[2px] border",
            paneSpan(n, i),
            active ? "border-brand bg-brand/20" : "border-foreground/40",
          )}
        />
      ))}
    </span>
  );
}

export function LayoutMenu({
  count,
  onChange,
  syncSymbol,
  onSyncSymbolChange,
}: {
  count: ChartCount;
  onChange: (n: ChartCount) => void;
  /** Every chart shows the selected chart's market (TradingView's "sync symbol"). */
  syncSymbol: boolean;
  onSyncSymbolChange: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  return (
    <div ref={ref} className="relative flex items-center gap-0.5 @max-[40rem]:static">
      {count > 1 && (
        <button
          type="button"
          onClick={() => onChange(1)}
          title="Back to one chart"
          className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium"
        >
          <Square className="size-3.5" />1 chart
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Chart layout"
        title="Chart layout: several charts at once"
        className={cn(
          "grid size-7 place-items-center rounded-md transition-colors",
          count > 1
            ? "text-brand-ink bg-brand/10"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <LayoutGrid className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-72 max-w-[100cqw] rounded-lg border p-2 shadow-xl">
          <p className="px-1 text-[12px] font-semibold">Chart layout</p>
          <p className="text-muted mt-0.5 mb-2 px-1 text-[10.5px] leading-snug">
            Watch several markets or timeframes at once. Click a chart to trade and draw on it.
          </p>
          <div className="grid grid-cols-2 gap-0.5">
            {CHART_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  onChange(n);
                  setOpen(false);
                }}
                aria-pressed={n === count}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[12px]",
                  n === count
                    ? "bg-brand/10 text-brand-ink font-semibold"
                    : "hover:bg-foreground/5",
                )}
              >
                <Diagram n={n} active={n === count} />
                {LAYOUTS[n].label}
              </button>
            ))}
          </div>
          <label className="border-border mt-2 flex items-start gap-2 border-t px-1 pt-2 text-[12px]">
            <input
              type="checkbox"
              checked={syncSymbol}
              onChange={(e) => onSyncSymbolChange(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Same market on every chart
              <span className="text-muted block text-[10.5px] leading-snug">
                Pick a market on one chart and all follow; each keeps its own timeframe. Off: each
                chart has its own market.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
