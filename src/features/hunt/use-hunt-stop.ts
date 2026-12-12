/**
 * Your Hunt stop setting (hunt.ts StopSettings), read from three small
 * preferences: where the stop goes, and the fixed distance in pips (forex,
 * gold) or % (crypto). An unknown saved rule falls back to the default.
 */
"use client";

import { useLocalPref } from "@/features/trade/use-local-pref";
import { DEFAULT_STOP, type StopSettings } from "./hunt";
import {
  HUNT_STOP_PCT_PREF,
  HUNT_STOP_PIPS_PREF,
  HUNT_STOP_RULE_PREF,
  stopFrom,
} from "./hunt-prefs";

export function useHuntStop() {
  const [rule, setRule] = useLocalPref<string>(HUNT_STOP_RULE_PREF, DEFAULT_STOP.rule);
  const [pips, setPips] = useLocalPref<number>(HUNT_STOP_PIPS_PREF, DEFAULT_STOP.pips);
  const [pct, setPct] = useLocalPref<number>(HUNT_STOP_PCT_PREF, DEFAULT_STOP.pct);
  const settings: StopSettings = stopFrom(rule, pips, pct);
  return { settings, setRule, setPips, setPct };
}
