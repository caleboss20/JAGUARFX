/**
 * Mirror: "Parts or the full target?" For every trade you closed in parts
 * (take profit in parts, automatic or by hand), what would the SAME trade
 * have made if you had held all of it to your target, with your first stop?
 *
 * Added up over many trades, this answers a doubt every trader using
 * partials has ("I banked a part, then price hit my real target"): is taking
 * parts helping or hurting YOUR strategy? It advises, never decides.
 *
 *   held to target:  price reached the target before the first stop  = +planned R
 *   held to stop:    price reached the first stop first              = -1R
 *   still open:      neither yet (too early to say; left out)
 *
 * If one candle touched both, we can't see which came first, so we assume the
 * stop (the cautious answer, as in "What if you'd left it alone?"). The
 * candle the trade opened in is skipped: part of it came before your entry.
 * Costs: the trade's own fees are taken off both sides, so the comparison is
 * about the exits, not the fees (holding would pay about the same).
 *
 * Pure, tested in parts-vs-full.test.ts; prices are fetched by
 * parts-vs-full-client.ts.
 */
import { plannedRR, riskUsd, type Candle } from "@/features/journal/trade-story";
import type { MirrorTrade } from "./mirror";

/** A trade's parts, as saved: each one closed (`done`) or not. */
type WithParts = MirrorTrade & { fees?: number };

export type PartsVsFull = {
  id: string;
  /** Where the price went first, from your entry: your target, your first stop, or neither yet. */
  outcome: "target" | "stop" | "open";
  /** What you actually made, after costs. */
  withParts: number;
  /** What holding everything to the target would have made, after the same costs. */
  ifHeld: number;
};

/** Decided trades needed before Mirror gives a verdict (fewer is just luck). */
export const VERDICT_MIN_TRADES = 10;
/** Differences smaller than this share of the total risk count as "about the same". */
export const SAME_WITHIN = 0.05;

/** Did at least one part of this trade close before the rest? */
export function closedInParts(t: MirrorTrade): boolean {
  return (t.parts ?? []).some((p) => !!p?.done);
}

/** The target your plan had: the first one you set (moving it is a different question). */
function planTarget(t: MirrorTrade): number | undefined {
  return t.initialTakeProfit ?? t.takeProfit;
}

/** Where price went first after you entered: target, first stop, or neither (yet). */
export function heldOutcome(t: MirrorTrade, candles: Candle[]): PartsVsFull["outcome"] {
  const target = planTarget(t);
  if (target === undefined) return "open";
  const stop = t.initialStopLoss ?? t.stopLoss;
  const buy = t.side === "buy";
  for (const c of [...candles].sort((a, b) => a.time - b.time)) {
    if (c.time < t.openedAt) continue; // the entry candle: part of it came before you entered
    const hitStop = buy ? c.low <= stop : c.high >= stop;
    const hitTarget = buy ? c.high >= target : c.low <= target;
    if (hitStop) return "stop";
    if (hitTarget) return "target";
  }
  return "open";
}

/** The comparison for one trade, or null if it wasn't closed in parts or can't be measured. */
export function partsVsFull(t: WithParts, candles: Candle[]): PartsVsFull | null {
  if (!closedInParts(t)) return null;
  const target = planTarget(t);
  const risk = riskUsd(t);
  const rr = plannedRR({ ...t, takeProfit: target });
  if (target === undefined || !rr || !(risk > 0)) return null;
  const outcome = heldOutcome(t, candles);
  const costs = Number.isFinite(t.fees) ? (t.fees as number) : 0;
  const heldGross = outcome === "target" ? rr * risk : outcome === "stop" ? -risk : 0;
  return { id: t.id, outcome, withParts: t.pnl, ifHeld: heldGross - costs };
}

export type PartsVsFullTotals = {
  /** Trades where the price reached the target or the stop, so we know what holding would have done. */
  decided: number;
  /** Trades still undecided (left out of the totals). */
  open: number;
  withParts: number;
  ifHeld: number;
  /** How many decided trades each way did better. */
  partsBetter: number;
  heldBetter: number;
  /** Price went on to the full target after you took a part. */
  reachedTarget: number;
  /** Price went to your first stop: the part you banked saved you. */
  reachedStop: number;
  /** "parts", "held" or "same" once there are enough trades; "early" before. */
  verdict: "parts" | "held" | "same" | "early";
};

/** Add the trades up and say which way has paid better, once there are enough of them. */
export function partsVsFullTotals(results: PartsVsFull[], totalRisk = 0): PartsVsFullTotals {
  const decided = results.filter((r) => r.outcome !== "open");
  const withParts = decided.reduce((s, r) => s + r.withParts, 0);
  const ifHeld = decided.reduce((s, r) => s + r.ifHeld, 0);
  const gap = ifHeld - withParts;
  // "About the same" = within 5% of the risk taken on these trades (or $1 when unknown).
  const same = Math.abs(gap) <= Math.max(1, totalRisk * SAME_WITHIN);
  return {
    decided: decided.length,
    open: results.length - decided.length,
    withParts,
    ifHeld,
    partsBetter: decided.filter((r) => r.withParts > r.ifHeld).length,
    heldBetter: decided.filter((r) => r.ifHeld > r.withParts).length,
    reachedTarget: decided.filter((r) => r.outcome === "target").length,
    reachedStop: decided.filter((r) => r.outcome === "stop").length,
    verdict:
      decided.length < VERDICT_MIN_TRADES ? "early" : same ? "same" : gap > 0 ? "held" : "parts",
  };
}

/** The 1R risk of the decided trades, added up (for "about the same"). */
export function riskOf(trades: MirrorTrade[], results: PartsVsFull[]): number {
  const decided = new Set(results.filter((r) => r.outcome !== "open").map((r) => r.id));
  return trades.filter((t) => decided.has(t.id)).reduce((s, t) => s + Math.max(0, riskUsd(t)), 0);
}
