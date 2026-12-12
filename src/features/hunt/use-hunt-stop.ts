/**
 * Your Hunt stop setting (hunt.ts StopSettings), read from three small
 * preferences: where the stop goes, and the fixed distance in pips (forex,
 * gold) or % (crypto). An unknown saved rule falls back to the default.
 */
"use client";

import { useLocalPref } from "@/features/trade/use-local-pref";
import { DEFAULT_STOP, type StopRule, type StopSettings } from "./hunt";
import { HUNT_STOP_PCT_PREF, HUNT_STOP_PIPS_PREF, HUNT_STOP_RULE_PREF } from "./hunt-store";

const RULES: readonly StopRule[] = ["wick", "swing", "fixed"];

export function useHuntStop() {
  const [rule, setRule] = useLocalPref<string>(HUNT_STOP_RULE_PREF, DEFAULT_STOP.rule);
  const [pips, setPips] = useLocalPref<number>(HUNT_STOP_PIPS_PREF, DEFAULT_STOP.pips);
  const [pct, setPct] = useLocalPref<number>(HUNT_STOP_PCT_PREF, DEFAULT_STOP.pct);
  const settings: StopSettings = {
    rule: (RULES as readonly string[]).includes(rule) ? (rule as StopRule) : DEFAULT_STOP.rule,
    pips: pips > 0 ? pips : DEFAULT_STOP.pips,
    pct: pct > 0 ? pct : DEFAULT_STOP.pct,
  };
  return { settings, setRule, setPips, setPct };
}
