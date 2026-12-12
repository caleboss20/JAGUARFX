/**
 * What your habits cost, in dollars (Mirror page). Pure functions, tested in
 * mistakes.test.ts.
 *
 *   mistakesLedger()  the money lost on trades you tagged with a mistake in
 *                     the journal, plus the ones Jaguar can see by itself
 *                     (stop moved further, revenge trades)
 *   leftAlone()       for a trade you closed by hand: what would have
 *                     happened if you had left the stop and target alone
 */
import {
  excursions,
  firstTargetR,
  plannedRR,
  resultR,
  riskUsd,
  targetWasMoved,
  type Candle,
} from "@/features/journal/trade-story";
import { revengeTrades, type MirrorReview, type MirrorTrade } from "./mirror";

export type LedgerRow = {
  /** "Moved my stop", "Revenge trade", ... */
  label: string;
  /** Losing trades with this mistake. */
  trades: number;
  /** Dollars it cost (positive). */
  cost: number;
};

const AUTO_STOP = "Moved my stop further";
const AUTO_REVENGE = "Revenge trade";

/** The stop ended further away than where it started. */
export function widened(t: MirrorTrade): boolean {
  const start = t.initialStopLoss;
  if (start === undefined) return false;
  return t.side === "buy" ? t.stopLoss < start - 1e-12 : t.stopLoss > start + 1e-12;
}

/**
 * Cost per mistake, costliest first. A tagged mistake costs what the losing
 * trade lost. "Moved my stop further" costs only the part beyond the loss you
 * first planned (losing 1R was the plan; the rest was the move). A trade with
 * two mistakes counts under both, so the rows can add up to more than you lost.
 */
export function mistakesLedger(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): LedgerRow[] {
  const rows = new Map<string, LedgerRow>();
  const add = (label: string, cost: number) => {
    if (cost <= 0.005) return;
    const r = rows.get(label) ?? { label, trades: 0, cost: 0 };
    r.trades += 1;
    r.cost += cost;
    rows.set(label, r);
  };
  const revenge = revengeTrades(trades);

  for (const t of trades) {
    if (t.pnl >= 0) continue;
    const loss = -t.pnl;
    const tags = new Set((reviews[t.id]?.mistakes ?? []).filter((m) => m && m !== "None"));
    const moved = widened(t);
    if (moved) {
      add(AUTO_STOP, Math.max(0, loss - riskUsd(t)));
      tags.delete("Moved my stop");
    }
    if (revenge.has(t.id)) {
      add(AUTO_REVENGE, loss);
      tags.delete("Revenge trade");
    }
    for (const m of tags) add(m, loss);
  }
  return [...rows.values()].sort((a, b) => b.cost - a.cost);
}

export type LeftAlone = {
  /** What the price did after you closed. */
  outcome: "target" | "stop" | "neither";
  /** Dollars the trade would have ended on (before costs), if it was decided. */
  ifLeft: number;
  /** ifLeft - what you actually got. Positive = closing early cost you. */
  diff: number;
};

/**
 * A hand-closed trade with a stop and a target: which one did the price reach
 * first after you closed? If one candle touched both we can't tell which came
 * first, so we assume the stop (the cautious answer).
 */
export function leftAlone(t: MirrorTrade, candles: Candle[]): LeftAlone | null {
  if (t.reason !== "manual" || t.takeProfit === undefined) return null;
  const rr = plannedRR(t);
  const risk = riskUsd(t);
  if (!rr || risk <= 0) return null;
  const stop = t.initialStopLoss ?? t.stopLoss;
  const buy = t.side === "buy";
  for (const c of candles) {
    if (c.time < t.closedAt - 1) continue;
    const hitStop = buy ? c.low <= stop : c.high >= stop;
    const hitTarget = buy ? c.high >= t.takeProfit : c.low <= t.takeProfit;
    if (hitStop) return { outcome: "stop", ifLeft: -risk, diff: -risk - t.pnl };
    if (hitTarget) return { outcome: "target", ifLeft: rr * risk, diff: rr * risk - t.pnl };
  }
  return { outcome: "neither", ifLeft: 0, diff: 0 };
}

/** Add up the what-ifs: how much your early closes cost you, and saved you. */
export function leftAloneTotals(results: LeftAlone[]) {
  const decided = results.filter((r) => r.outcome !== "neither");
  return {
    decided: decided.length,
    cost: decided.reduce((s, r) => s + Math.max(0, r.diff), 0),
    saved: decided.reduce((s, r) => s + Math.max(0, -r.diff), 0),
    toTarget: decided.filter((r) => r.outcome === "target").length,
    toStop: decided.filter((r) => r.outcome === "stop").length,
  };
}

export type TargetMoveResult = {
  /** Price reached the target you first set while the trade was open. */
  reached: boolean;
  /** Dollars your first target would have paid, minus what you got. Positive = moving it cost you. */
  diff: number;
};

/**
 * A trade whose target you moved further (or removed): did moving it cost
 * you or pay you? If price reached your first target, your plan would have
 * paid that target, so the difference is real money. If it never reached it,
 * moving it changed nothing you could have banked (diff 0). Undefined for
 * trades whose target wasn't moved, or whose risk is unknown.
 */
export function targetMoveResult(
  t: MirrorTrade,
  candles: Candle[],
  barMs: number,
): TargetMoveResult | undefined {
  if (!targetWasMoved(t)) return undefined;
  const planR = firstTargetR(t);
  const risk = riskUsd(t);
  if (planR === undefined || !(risk > 0)) return undefined;
  const { originalTargetReached } = excursions(t, candles, barMs);
  if (!originalTargetReached) return { reached: false, diff: 0 };
  return { reached: true, diff: (planR - resultR(t)) * risk };
}

/** Moving targets, added up: what it cost when it cost, what it paid when it paid. */
export function targetMoveTotals(results: TargetMoveResult[]) {
  const reached = results.filter((r) => r.reached);
  return {
    moved: results.length,
    reached: reached.length,
    cost: reached.reduce((s, r) => s + Math.max(0, r.diff), 0),
    paid: reached.reduce((s, r) => s + Math.max(0, -r.diff), 0),
  };
}
