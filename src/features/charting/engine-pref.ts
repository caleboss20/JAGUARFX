"use client";
/**
 * Which chart draws the Trade page on this device: "classic" (Lightweight
 * Charts, the default) or "vela" (the new one, still being tested). Switched
 * on the hidden /chart-lab page only.
 */
import { useLocalPref } from "@/features/trade/use-local-pref";

export type ChartEngine = "classic" | "vela";
const KEY = "jaguar-chart-engine";

export function useChartEngine(): ChartEngine {
  return useLocalPref<string>(KEY, "classic")[0] === "vela" ? "vela" : "classic";
}

export const useChartEnginePref = () => useLocalPref<string>(KEY, "classic");
