"use client";
/**
 * Trade or Analysis. Analysis is for people who come to read charts, not to
 * paper trade: no balance, equity, order panel or trades list, just the chart
 * with one row of tools above it, like TradingView. Trading carries on
 * underneath (stops and targets still fire); switch back any time.
 */
import { CandlestickChart, LineChart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocalPref } from "../use-local-pref";

export type WorkMode = "trade" | "analysis";
export const WORK_MODE_KEY = "jaguar-work-mode";

export function useWorkMode(): [WorkMode, (m: WorkMode) => void] {
  const [raw, set] = useLocalPref<string>(WORK_MODE_KEY, "trade");
  return [raw === "analysis" ? "analysis" : "trade", set];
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
