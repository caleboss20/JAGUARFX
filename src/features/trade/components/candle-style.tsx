"use client";
/**
 * Candle colours. Many traders (and mentors) prefer calm monochrome candles
 * to green / red, so the chart offers:
 *   color  green up / red down (default)
 *   ash    light ash up / black down, thin dark outline
 *   hollow white (empty) up / black down, like a printed chart
 * In dark mode "black" becomes the light text colour so candles stay visible.
 */
import { CandlestickChart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type CandleStyle = "color" | "ash" | "hollow";

/** Chart backgrounds you can pick (null = Jaguar's own, which follows light and dark). */
export const CHART_BACKGROUNDS: { id: string; label: string; color: string | null }[] = [
  { id: "jaguar", label: "Jaguar's own (follows light and dark)", color: null },
  { id: "white", label: "White", color: "#ffffff" },
  { id: "paper", label: "Paper", color: "#fbf7ee" },
  { id: "mist", label: "Mist", color: "#eef1f5" },
  { id: "navy", label: "Night blue", color: "#0f1724" },
  { id: "black", label: "Black", color: "#0a0a0b" },
];
export const CHART_BACKGROUND_PREF = "jaguar-chart-background";
/** A saved background id as its colour (unknown ids: Jaguar's own). */
export const backgroundColor = (id: string) =>
  CHART_BACKGROUNDS.find((b) => b.id === id)?.color ?? null;

type Palette = { surface: string; foreground: string; profit: string; loss: string };

const ASH = "#b2b5be";

export function candleColors(style: string, p: Palette) {
  if (style === "ash")
    return {
      upColor: ASH,
      downColor: p.foreground,
      borderVisible: true,
      borderUpColor: p.foreground,
      borderDownColor: p.foreground,
      wickUpColor: p.foreground,
      wickDownColor: p.foreground,
    };
  if (style === "hollow")
    return {
      upColor: p.surface,
      downColor: p.foreground,
      borderVisible: true,
      borderUpColor: p.foreground,
      borderDownColor: p.foreground,
      wickUpColor: p.foreground,
      wickDownColor: p.foreground,
    };
  return {
    upColor: p.profit,
    downColor: p.loss,
    borderVisible: false,
    wickUpColor: p.profit,
    wickDownColor: p.loss,
  };
}

/** Volume bar colour (before transparency) for a candle direction. */
export function volumeBase(style: string, p: Palette, up: boolean) {
  if (style === "color") return up ? p.profit : p.loss;
  return p.foreground;
}

const OPTIONS: { id: CandleStyle; label: string; up: string; down: string; outline?: boolean }[] = [
  { id: "color", label: "Green & red", up: "var(--color-profit)", down: "var(--color-loss)" },
  { id: "ash", label: "Ash & black", up: ASH, down: "var(--color-foreground)", outline: true },
  {
    id: "hollow",
    label: "White & black",
    up: "var(--color-surface)",
    down: "var(--color-foreground)",
    outline: true,
  },
];

function Swatch({ up, down, outline }: { up: string; down: string; outline?: boolean }) {
  const candle = (fill: string, h: string, mt: string) => (
    <span className="flex flex-col items-center">
      <span className="bg-foreground h-1 w-px" />
      <span
        className={cn("w-2 rounded-[1px]", h, mt, outline && "border-foreground border")}
        style={{ background: fill }}
      />
      <span className="bg-foreground h-1 w-px" />
    </span>
  );
  return (
    <span className="flex items-end gap-1" aria-hidden>
      {candle(up, "h-3", "")}
      {candle(down, "h-4", "")}
    </span>
  );
}

export function CandleStyleMenu({
  style,
  onChange,
  showVolume,
  onShowVolumeChange,
  showHours,
  onShowHoursChange,
  background,
  onBackgroundChange,
  showSessions,
  onShowSessionsChange,
}: {
  /** Asia, London and New York as thin lines along the chart's bottom. */
  showSessions?: boolean;
  onShowSessionsChange?: (v: boolean) => void;
  /** A CHART_BACKGROUNDS id. */
  background?: string;
  onBackgroundChange?: (id: string) => void;
  /** Undefined: not enough trades yet, so the option isn't shown. */
  showHours?: boolean;
  onShowHoursChange?: (v: boolean) => void;
  style: string;
  onChange: (s: CandleStyle) => void;
  showVolume: boolean;
  onShowVolumeChange: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative @max-[40rem]:static">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Chart style"
        title="Chart style: candle colours, volume"
        className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 place-items-center rounded-md"
      >
        <CandlestickChart className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-48 rounded-lg border p-1.5 shadow-xl">
          <p className="text-muted px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
            Candle colours
          </p>
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={style === o.id}
              onClick={() => {
                onChange(o.id);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[12px]",
                style === o.id
                  ? "bg-brand/10 text-brand-ink font-semibold"
                  : "hover:bg-foreground/5",
              )}
            >
              <Swatch up={o.up} down={o.down} outline={o.outline} />
              {o.label}
            </button>
          ))}
          <label className="border-border mt-1.5 flex cursor-pointer items-center gap-2 border-t px-2 pt-2 pb-1 text-[12px]">
            <input
              type="checkbox"
              checked={showVolume}
              onChange={(e) => onShowVolumeChange(e.target.checked)}
              className="accent-brand size-3.5"
            />
            Show volume bars
          </label>
          {showHours !== undefined && (
            <label className="flex cursor-pointer items-start gap-2 px-2 pt-1 pb-1 text-[12px]">
              <input
                type="checkbox"
                checked={showHours}
                onChange={(e) => onShowHoursChange?.(e.target.checked)}
                className="accent-brand mt-0.5 size-3.5"
              />
              <span>
                Shade my best and worst hours
                <span className="text-muted block text-[11px]">
                  Green: hours your trades made money. Red: lost. 1h charts and below.
                </span>
              </span>
            </label>
          )}
          {onShowSessionsChange && (
            <label className="flex cursor-pointer items-start gap-2 px-2 pt-1 pb-1 text-[12px]">
              <input
                type="checkbox"
                checked={!!showSessions}
                onChange={(e) => onShowSessionsChange(e.target.checked)}
                className="accent-brand mt-0.5 size-3.5"
              />
              <span>
                Show trading sessions
                <span className="text-muted block text-[11px]">
                  Asia, London and New York as thin lines along the bottom. 1h charts and below.
                </span>
              </span>
            </label>
          )}
          {onBackgroundChange && (
            <div className="border-border mt-1 border-t px-2 pt-2 pb-1">
              <p className="text-muted text-[11px]">Background</p>
              <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Chart background">
                {CHART_BACKGROUNDS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onBackgroundChange(b.id)}
                    aria-pressed={(background ?? "jaguar") === b.id}
                    aria-label={b.label}
                    title={b.label}
                    className={cn(
                      "border-border size-6 rounded-md border",
                      (background ?? "jaguar") === b.id && "ring-brand ring-2 ring-offset-1",
                      !b.color && "bg-surface grid place-items-center",
                    )}
                    style={b.color ? { background: b.color } : undefined}
                  >
                    {!b.color && <span className="bg-brand size-2 rounded-full" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
