/**
 * "Map before you trade": has this market been mapped today? A market counts
 * as mapped once you draw anything on its chart that day: a level, a zone, a
 * trend line. Stored per market as the local day it was last mapped, so it
 * resets every morning. Read by plan-rules' mapReason (a Strategy setting).
 * Pure helpers (structure-map.test.ts) plus the saved key.
 */
import { dayKey } from "@/features/journal/journal-stats";
import { parseStored } from "@/lib/stored";

export const MAPPED_KEY = "jaguar-mapped";

/** Saved data read safely: market -> the day it was last mapped ("2026-12-12"). */
export function readMapped(raw: string | null): Record<string, string> {
  const v = parseStored<Record<string, unknown>>(raw, {});
  const out: Record<string, string> = {};
  for (const [k, d] of Object.entries(v)) if (typeof d === "string") out[k] = d;
  return out;
}

export function mappedToday(mapped: Record<string, string>, symbol: string, now: number) {
  return mapped[symbol] === dayKey(now);
}

export function markMapped(mapped: Record<string, string>, symbol: string, now: number) {
  return { ...mapped, [symbol]: dayKey(now) };
}

/** Did the drawings list gain a drawing it didn't have (one you just drew)? */
export function drewSomething(before: Set<string>, now: { id: string }[]): boolean {
  return now.some((d) => !before.has(d.id));
}
