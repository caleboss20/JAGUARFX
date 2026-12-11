"use client";
/**
 * Several charts in one window (TradingView's paid "multi-chart layouts";
 * free on Jaguar). 1 to 5 charts; each pane keeps its own market and
 * timeframe. Click a pane to make it the active one: the market list, the
 * order panel and the drawing tools follow the active pane.
 */
import { LayoutGrid, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ChartCount = 1 | 2 | 3 | 4 | 5;

/** Grid template and how many cells (rows) the FIRST pane spans. */
const LAYOUTS: Record<ChartCount, { label: string; grid: string; firstSpan: string }> = {
  1: { label: "1 chart", grid: "grid-cols-1 grid-rows-1", firstSpan: "" },
  2: { label: "2 charts side by side", grid: "grid-cols-2 grid-rows-1", firstSpan: "" },
  3: { label: "1 big + 2 small", grid: "grid-cols-2 grid-rows-2", firstSpan: "row-span-2" },
  4: { label: "4 charts (2 × 2)", grid: "grid-cols-2 grid-rows-2", firstSpan: "" },
  5: { label: "1 big + 4 small", grid: "grid-cols-3 grid-rows-2", firstSpan: "row-span-2" },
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
}: {
  count: ChartCount;
  onChange: (n: ChartCount) => void;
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
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-60 rounded-lg border p-2 shadow-xl">
          <p className="px-1 text-[12px] font-semibold">Chart layout</p>
          <p className="text-muted mt-0.5 mb-2 px-1 text-[10.5px] leading-snug">
            Watch several markets or timeframes at once. Click a chart to trade and draw on it.
          </p>
          {([1, 2, 3, 4, 5] as ChartCount[]).map((n) => (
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
                n === count ? "bg-brand/10 text-brand-ink font-semibold" : "hover:bg-foreground/5",
              )}
            >
              <Diagram n={n} active={n === count} />
              {LAYOUTS[n].label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
