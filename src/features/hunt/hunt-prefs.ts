/**
 * Hunt's settings: their saved names, and how a saved value is read back.
 *
 * Pure (no React, no browser), so the same reading runs in the browser
 * (hunt-watcher.tsx through useLocalPref) and on the server (server-hunt.ts,
 * which gets the raw saved strings from the cloud copy). A damaged value
 * falls back to the default, the same way useLocalPref does.
 */
import { DEFAULT_MIN_RR, DEFAULT_STOP, type StopRule, type StopSettings } from "./hunt";

/** Hunt alerts only when last time went at least this reward-to-risk (hunt.ts worthAlert). */
export const HUNT_MIN_RR_PREF = "jaguar-hunt-min-rr";
/** "Only setups that have proved themselves": the likely win rate needed (0 = off). */
export const HUNT_MIN_LIKELY_PREF = "jaguar-hunt-min-likely";
/** Check each setup against its bigger timeframe's trend (timeframes.ts); on by default. */
export const HUNT_TREND_PREF = "jaguar-hunt-trend";
/**
 * Pop-ups and sound when Hunt spots a setup (on by default). Separate from
 * watching: with pop-ups off, Hunt still watches and records every match.
 */
export const HUNT_POPUPS_PREF = "jaguar-hunt-popups";
/** Where Hunt's stop goes (hunt.ts StopSettings): the rule, and the fixed distance. */
export const HUNT_STOP_RULE_PREF = "jaguar-hunt-stop-rule";
export const HUNT_STOP_PIPS_PREF = "jaguar-hunt-stop-pips";
export const HUNT_STOP_PCT_PREF = "jaguar-hunt-stop-pct";

/** Every setting a scan needs. */
export type HuntPrefs = {
  minRR: number;
  minLikely: number;
  checkTrend: boolean;
  stop: StopSettings;
};

const STOP_RULES: readonly StopRule[] = ["wick", "swing", "fixed"];

/** A saved number, or the fallback when missing or damaged (same as useLocalPref). */
export function prefNumber(raw: string | null | undefined, fallback: number): number {
  if (raw === null || raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/** A saved yes/no: only the exact text "true" is yes; missing means the fallback. */
export function prefBoolean(raw: string | null | undefined, fallback: boolean): boolean {
  return raw === null || raw === undefined ? fallback : raw === "true";
}

/** The stop setting from its three saved values; anything unknown or not positive falls back. */
export function stopFrom(rule: string, pips: number, pct: number): StopSettings {
  return {
    rule: (STOP_RULES as readonly string[]).includes(rule) ? (rule as StopRule) : DEFAULT_STOP.rule,
    pips: pips > 0 ? pips : DEFAULT_STOP.pips,
    pct: pct > 0 ? pct : DEFAULT_STOP.pct,
  };
}

/** All of Hunt's settings from raw saved strings (`read` returns null when not saved). */
export function huntPrefsFrom(read: (key: string) => string | null | undefined): HuntPrefs {
  return {
    minRR: prefNumber(read(HUNT_MIN_RR_PREF), DEFAULT_MIN_RR),
    minLikely: prefNumber(read(HUNT_MIN_LIKELY_PREF), 0),
    checkTrend: prefBoolean(read(HUNT_TREND_PREF), true),
    stop: stopFrom(
      read(HUNT_STOP_RULE_PREF) ?? DEFAULT_STOP.rule,
      prefNumber(read(HUNT_STOP_PIPS_PREF), DEFAULT_STOP.pips),
      prefNumber(read(HUNT_STOP_PCT_PREF), DEFAULT_STOP.pct),
    ),
  };
}

/** Every saved key Hunt's settings use (the server asks the cloud for these). */
export const HUNT_PREF_KEYS = [
  HUNT_MIN_RR_PREF,
  HUNT_MIN_LIKELY_PREF,
  HUNT_TREND_PREF,
  HUNT_STOP_RULE_PREF,
  HUNT_STOP_PIPS_PREF,
  HUNT_STOP_PCT_PREF,
] as const;
