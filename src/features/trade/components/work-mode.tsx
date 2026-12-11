"use client";
/**
 * Trade or Analysis. Analysis is for people who come to read charts, not to
 * paper trade: no balance, equity, order panel or trades list, just the chart
 * with one row of tools above it, like TradingView. Trading carries on
 * underneath (stops and targets still fire); switch back any time.
 */
import { CandlestickChart, LineChart } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useLocalPref } from "../use-local-pref";

export type WorkMode = "trade" | "analysis";
export const WORK_MODE_KEY = "jaguar-work-mode";
/** Fired on window when you switch, so ModeNotice can say so. */
const SWITCHED = "jaguar-work-mode-switched";

export function useWorkMode(): [WorkMode, (m: WorkMode) => void] {
  const [raw, set] = useLocalPref<string>(WORK_MODE_KEY, "trade");
  const mode: WorkMode = raw === "analysis" ? "analysis" : "trade";
  const switchTo = useCallback(
    (next: WorkMode) => {
      if (next === mode) return;
      set(next);
      window.dispatchEvent(new CustomEvent<WorkMode>(SWITCHED, { detail: next }));
    },
    [mode, set],
  );
  return [mode, switchTo];
}

/** What each mode is, in one line, for the notice after switching. */
const SAID: Record<WorkMode, { title: string; text: string; Icon: typeof LineChart }> = {
  analysis: {
    title: "Analysis mode",
    text: "Just the chart and its tools. Your trades keep running.",
    Icon: LineChart,
  },
  trade: {
    title: "Trade mode",
    text: "Your account, order panel and trades are back.",
    Icon: CandlestickChart,
  },
};
/** How long the notice stays. */
const NOTICE_MS = 2600;

/**
 * A short notice in the middle of the screen when you switch, so it's clear
 * what changed. It fades out by itself and never blocks a click.
 */
export function ModeNotice() {
  const [shown, setShown] = useState<{ mode: WorkMode; key: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) =>
      setShown({ mode: (e as CustomEvent<WorkMode>).detail, key: Date.now() });
    window.addEventListener(SWITCHED, on);
    return () => window.removeEventListener(SWITCHED, on);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [shown]);
  if (!shown) return null;
  const { title, text, Icon } = SAID[shown.mode];
  return (
    <div
      key={shown.key}
      role="status"
      aria-live="polite"
      className="animate-fade-up border-border bg-surface pointer-events-none fixed top-1/3 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-3 rounded-2xl border px-5 py-3.5 shadow-xl"
    >
      <span className="bg-brand grid size-9 shrink-0 place-items-center rounded-full text-white">
        <Icon className="size-4.5" />
      </span>
      <span>
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="text-muted block text-[12.5px]">{text}</span>
      </span>
    </div>
  );
}

/** The switch, in the page's top bar (Trade) or the chart's (Analysis). */
export function WorkModeSwitch({ className }: { className?: string }) {
  const [mode, setMode] = useWorkMode();
  const option = (m: WorkMode, label: string, Icon: typeof LineChart, hint: string) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      aria-pressed={mode === m}
      title={hint}
      className={cn(
        "flex h-6 items-center gap-1 rounded px-2 text-[11.5px] font-medium transition-colors",
        mode === m ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
      )}
    >
      <Icon className="size-3.5" />
      <span className="max-xl:sr-only">{label}</span>
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Trade or analysis"
      className={cn("bg-surface-raised flex shrink-0 items-center rounded-md p-0.5", className)}
    >
      {option(
        "trade",
        "Trade",
        CandlestickChart,
        "Trade mode: practise trades with your paper account",
      )}
      {option(
        "analysis",
        "Analysis",
        LineChart,
        "Analysis mode: only the chart and its tools, more room, no balance or order panel",
      )}
    </div>
  );
}
