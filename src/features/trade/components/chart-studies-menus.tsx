"use client";
/**
 * Toolbar menus for how the chart looks (chart type) and which indicators are
 * on, plus the small legend chips that name each indicator on the chart.
 * Every indicator has a plain-English "What is this?" so beginners know what
 * they're looking at before they rely on it.
 */
import {
  ChartArea,
  ChartCandlestick,
  ChartLine,
  ChartNoAxesColumn,
  ChartSpline,
  ChevronDown,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CHART_TYPES,
  DEFAULT_INDICATORS,
  INDICATOR_INFO,
  clampSetting,
  type ChartType,
  type IndicatorId,
  type IndicatorSettings,
} from "../chart-studies";
import { STUDY_COLORS } from "./use-chart-studies";
import { cn } from "@/lib/utils";

/** Closes a dropdown on a click outside it or on Esc. */
function useDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function TypeIcon({ type, className }: { type: ChartType; className?: string }) {
  if (type === "line") return <ChartLine className={className} />;
  if (type === "area") return <ChartArea className={className} />;
  if (type === "bars") return <ChartNoAxesColumn className={className} />;
  if (type === "hollow")
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className={className}
      >
        <path d="M8 3v3M8 15v6M16 3v5M16 14v4" strokeLinecap="round" />
        <rect x="5" y="6" width="6" height="9" rx="1" />
        <rect x="13" y="8" width="6" height="6" rx="1" fill="currentColor" />
      </svg>
    );
  if (type === "heikin")
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className={className}
      >
        <path d="M6 4v3M6 13v4M12 6v3M12 15v3M18 9v3M18 17v3" strokeLinecap="round" />
        <rect x="4" y="7" width="4" height="6" rx="1" fill="currentColor" />
        <rect x="10" y="9" width="4" height="6" rx="1" fill="currentColor" />
        <rect x="16" y="12" width="4" height="5" rx="1" fill="currentColor" />
      </svg>
    );
  return <ChartCandlestick className={className} />;
}

export function ChartTypeMenu({
  type,
  onChange,
}: {
  type: ChartType;
  onChange: (t: ChartType) => void;
}) {
  const { open, setOpen, ref } = useDropdown();
  const current = CHART_TYPES.find((t) => t.id === type) ?? CHART_TYPES[0];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Chart type: ${current.label}`}
        title={`Chart type: ${current.label}`}
        className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 place-items-center rounded-md"
      >
        <TypeIcon type={type} className="size-4" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-72 rounded-lg border p-1.5 shadow-xl">
          <p className="text-muted px-2 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide uppercase">
            Chart type
          </p>
          {CHART_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={type === t.id}
              onClick={() => {
                onChange(t.id);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-start gap-3 rounded-md px-2 py-2 text-left",
                type === t.id ? "bg-brand/10" : "hover:bg-foreground/5",
              )}
            >
              <TypeIcon
                type={t.id}
                className={cn(
                  "mt-px size-4 shrink-0",
                  type === t.id ? "text-brand-ink" : "text-muted",
                )}
              />
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-[12.5px]",
                    type === t.id ? "text-brand-ink font-semibold" : "font-medium",
                  )}
                >
                  {t.label}
                </span>
                <span className="text-muted block text-[11.5px] leading-snug">{t.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ORDER: IndicatorId[] = ["sma", "ema", "bb", "rsi", "macd", "stoch", "atr"];

const FIELDS: Record<IndicatorId, { key: string; label: string }[]> = {
  sma: [{ key: "period", label: "Candles" }],
  ema: [{ key: "period", label: "Candles" }],
  bb: [
    { key: "period", label: "Candles" },
    { key: "mult", label: "Width" },
  ],
  rsi: [{ key: "period", label: "Candles" }],
  macd: [
    { key: "fast", label: "Fast" },
    { key: "slow", label: "Slow" },
    { key: "signal", label: "Signal" },
  ],
  atr: [{ key: "period", label: "Candles" }],
  stoch: [
    { key: "k", label: "%K" },
    { key: "smooth", label: "Smooth" },
    { key: "d", label: "%D" },
  ],
};

/** The short name shown on the chart, e.g. "MA 20" or "MACD 12 26 9". */
export function studyLabel(id: IndicatorId, s: IndicatorSettings): string {
  if (id === "sma") return `MA ${s.sma.period}`;
  if (id === "ema") return `EMA ${s.ema.period}`;
  if (id === "bb") return `BB ${s.bb.period} ${s.bb.mult}`;
  if (id === "rsi") return `RSI ${s.rsi.period}`;
  if (id === "atr") return `ATR ${s.atr.period}`;
  if (id === "stoch") return `Stoch ${s.stoch.k} ${s.stoch.smooth} ${s.stoch.d}`;
  return `MACD ${s.macd.fast} ${s.macd.slow} ${s.macd.signal}`;
}

function NumberField({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  // Typed text is kept while editing; it's checked when you leave the box.
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const v = Number(text);
    if (Number.isFinite(v) && text.trim() !== "") onChange(v);
    setText(null);
  };
  return (
    <label className="flex items-center gap-1.5 text-[11.5px]">
      <span className="text-muted">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="border-border bg-surface tabular focus:border-brand h-7 w-14 rounded-md border px-1.5 text-[12px] outline-none"
      />
    </label>
  );
}

export function IndicatorsMenu({
  value,
  onChange,
}: {
  value: IndicatorSettings;
  onChange: (s: IndicatorSettings) => void;
}) {
  const { open, setOpen, ref } = useDropdown();
  const [explain, setExplain] = useState<IndicatorId | null>(null);
  const count = ORDER.filter((id) => value[id].on).length;
  const set = (id: IndicatorId, patch: Record<string, number | boolean>) =>
    onChange({ ...value, [id]: { ...value[id], ...patch } });

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Indicators: moving averages, Bollinger Bands, RSI, MACD, Stochastic, ATR"
        className={cn(
          "flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium",
          count
            ? "text-brand-ink bg-brand/10"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <ChartSpline className="size-4" />
        <span className="@max-[44rem]:hidden">Indicators</span>
        {count > 0 && <span className="tabular text-[11px]">{count}</span>}
        <ChevronDown className="size-3 opacity-60" />
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 max-h-[75vh] w-[22rem] overflow-y-auto rounded-xl border p-2 shadow-xl">
          <div className="flex items-center px-2 pt-1 pb-2">
            <p className="text-[13px] font-semibold">Indicators</p>
            {count > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChange(
                    Object.fromEntries(
                      ORDER.map((id) => [id, { ...value[id], on: false }]),
                    ) as IndicatorSettings,
                  )
                }
                className="text-muted hover:text-foreground ml-auto text-[11.5px] font-medium"
              >
                Turn all off
              </button>
            )}
          </div>
          <p className="text-muted px-2 pb-2 text-[11.5px] leading-snug">
            Tools that turn past prices into lines to help you read the chart. They describe what
            already happened; none of them can tell you what happens next.
          </p>
          <ul className="space-y-1">
            {ORDER.map((id) => {
              const info = INDICATOR_INFO[id];
              const on = value[id].on;
              const settings = value[id] as Record<string, number | boolean>;
              return (
                <li
                  key={id}
                  className={cn("rounded-lg px-2 py-2", on ? "bg-foreground/[0.035]" : "")}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className="mt-1.5 size-2 shrink-0 rounded-full"
                      style={{ background: STUDY_COLORS[id] }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold">{info.name}</p>
                      <p className="text-muted text-[11.5px] leading-snug">{info.short}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`Show ${info.name}`}
                      onClick={() => set(id, { on: !on })}
                      className={cn(
                        "relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors",
                        on ? "bg-brand" : "bg-foreground/20",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]",
                          on ? "left-[18px]" : "left-0.5",
                        )}
                      />
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-[18px]">
                    {on &&
                      FIELDS[id].map((f) => (
                        <NumberField
                          key={f.key}
                          label={f.label}
                          step={f.key === "mult" ? 0.1 : 1}
                          value={settings[f.key] as number}
                          onChange={(v) => set(id, { [f.key]: clampSetting(f.key, v) })}
                        />
                      ))}
                    {on &&
                      FIELDS[id].some(
                        (f) =>
                          settings[f.key] !==
                          (DEFAULT_INDICATORS[id] as Record<string, number | boolean>)[f.key],
                      ) && (
                        <button
                          type="button"
                          onClick={() => set(id, { ...DEFAULT_INDICATORS[id], on: true })}
                          className="text-muted hover:text-foreground text-[11.5px] underline-offset-2 hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    <button
                      type="button"
                      aria-expanded={explain === id}
                      onClick={() => setExplain(explain === id ? null : id)}
                      className="text-brand-ink text-[11.5px] font-medium underline-offset-2 hover:underline"
                    >
                      {explain === id ? "Hide explanation" : "What is this?"}
                    </button>
                  </div>
                  {explain === id && (
                    <div className="border-border mt-2 ml-[18px] space-y-2 rounded-lg border p-2.5 text-[12px] leading-relaxed">
                      <p>
                        <b className="font-semibold">What it shows. </b>
                        {info.what}
                      </p>
                      <p>
                        <b className="font-semibold">How traders use it. </b>
                        {info.how}
                      </p>
                      <p className="text-muted text-[11.5px]">
                        {info.pane === "own"
                          ? "Shown in its own panel under the price."
                          : "Drawn on top of the price."}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "MA 20  EMA 50 ×" chips beside the chart's legend; × turns one off. */
export function StudyChips({
  value,
  onChange,
}: {
  value: IndicatorSettings;
  onChange: (s: IndicatorSettings) => void;
}) {
  const on = ORDER.filter((id) => value[id].on);
  if (!on.length) return null;
  return (
    <>
      {on.map((id) => (
        <span
          key={id}
          className="group/chip bg-surface/80 pointer-events-auto flex items-center gap-1 rounded px-1 text-[11px] font-medium"
          title={INDICATOR_INFO[id].short}
        >
          <span className="size-1.5 rounded-full" style={{ background: STUDY_COLORS[id] }} />
          <span style={{ color: STUDY_COLORS[id] }}>{studyLabel(id, value)}</span>
          <button
            type="button"
            aria-label={`Remove ${INDICATOR_INFO[id].name}`}
            onClick={() => onChange({ ...value, [id]: { ...value[id], on: false } })}
            className="text-muted hover:text-foreground grid size-4 place-items-center rounded opacity-60 group-hover/chip:opacity-100"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </>
  );
}
