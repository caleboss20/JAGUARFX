/**
 * "Your take profit is close": how far an open trade has come toward its
 * target, and whether to tell you (once per trade and target).
 */
import type { Position } from "./paper-engine";

export const TARGET_NEAR_PREF = "jaguar-target-near";
/** How far along (percent of the way from entry to target) before Jaguar tells you. */
export const TARGET_NEAR_AT_PREF = "jaguar-target-near-at";
export const TARGET_NEAR_STEPS = [70, 80, 90, 95] as const;

/** 0 at entry, 1 at the target (above 1 past it); undefined without a target. */
export function towardTarget(
  p: Pick<Position, "side" | "entry" | "takeProfit">,
  price: number,
): number | undefined {
  if (p.takeProfit === undefined || p.takeProfit === p.entry) return undefined;
  return (price - p.entry) / (p.takeProfit - p.entry);
}

/** Positions that just came within `atPct`% of the way to their target, not told yet. */
export function dueNearTarget(
  positions: Position[],
  priceOf: (symbol: string) => number | undefined,
  atPct: number,
  told: Set<string>,
): { p: Position; progress: number; key: string }[] {
  const out: { p: Position; progress: number; key: string }[] = [];
  for (const p of positions) {
    const price = priceOf(p.symbol);
    if (price === undefined) continue;
    const progress = towardTarget(p, price);
    if (progress === undefined || progress < atPct / 100 || progress >= 1) continue;
    const key = `${p.id}:${p.takeProfit}`;
    if (told.has(key)) continue;
    out.push({ p, progress, key });
  }
  return out;
}
