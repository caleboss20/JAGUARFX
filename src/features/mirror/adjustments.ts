/**
 * How you change a trade once it's open, and the gap between the trade you
 * planned and the one you took (Mirror and the Dashboard). Pure functions,
 * tested in adjustments.test.ts.
 *
 *   adjustments()    each kind of change, with the feeling usually behind it
 *                    and what those trades made: closing a winner before its
 *                    target (fear of giving it back), closing a loser before
 *                    the stop (fear, or a planned cut), moving the stop
 *                    further (hope), moving the target further (greed)
 *   executionGap()   the reward you planned against what you kept on winners
 *
 * Feelings are named as what's usual, never as a diagnosis: the trader's own
 * plan decides whether a change was right.
 */
import { plannedRR, resultR, targetWasMoved } from "@/features/journal/trade-story";
import type { MirrorTrade } from "./mirror";
import { widened } from "./mistakes";

export type AdjustmentKind = "early-win" | "early-loss" | "stop-further" | "target-further";

export type Adjustment = {
  kind: AdjustmentKind;
  /** "Closed a winner before its target" */
  label: string;
  /** The feeling usually behind it, in plain words. */
  feeling: string;
  trades: number;
  /** What those trades made in all. */
  net: number;
  /** Average result of those trades, in R. */
  avgR: number;
};

const WORDS: Record<AdjustmentKind, { label: string; feeling: string }> = {
  "early-win": {
    label: "Closed a winner before its target",
    feeling: "Usually fear of giving the profit back, or impatience.",
  },
  "early-loss": {
    label: "Closed a loser before its stop",
    feeling: "Fear, or a cut your plan allows. Only your plan can say which.",
  },
  "stop-further": {
    label: "Moved the stop further away",
    feeling: "Hope: not wanting to be wrong. It turns a small planned loss into a big one.",
  },
  "target-further": {
    label: "Moved the target further away",
    feeling: "Greed, or fear of missing a bigger move.",
  },
};

/** Which changes you made to a trade after opening it. */
export function adjustmentsOf(t: MirrorTrade): AdjustmentKind[] {
  const out: AdjustmentKind[] = [];
  const byHand = t.reason === "manual";
  if (byHand && t.pnl > 0 && t.takeProfit !== undefined) out.push("early-win");
  if (byHand && t.pnl < 0) out.push("early-loss");
  if (widened(t)) out.push("stop-further");
  if (targetWasMoved(t)) out.push("target-further");
  return out;
}

/** Each change you made, most common first (changes you never made are left out). */
export function adjustments(trades: MirrorTrade[]): Adjustment[] {
  const groups = new Map<AdjustmentKind, MirrorTrade[]>();
  for (const t of trades)
    for (const kind of adjustmentsOf(t)) groups.set(kind, [...(groups.get(kind) ?? []), t]);
  return [...groups.entries()]
    .map(([kind, ts]) => ({
      kind,
      ...WORDS[kind],
      trades: ts.length,
      net: ts.reduce((s, t) => s + t.pnl, 0),
      avgR: ts.reduce((s, t) => s + resultR(t), 0) / ts.length,
    }))
    .sort((a, b) => b.trades - a.trades || a.net - b.net);
}

/** Fewer winners with a planned target than this, and the gap isn't shown. */
export const MIN_GAP_TRADES = 3;

export type ExecutionGap = {
  /** Winners with a planned target. */
  trades: number;
  /** Average reward you planned on them, in R. */
  plannedR: number;
  /** Average you actually kept on them, in R. */
  keptR: number;
  /** keptR / plannedR, 0 to 1 or more. */
  share: number;
};

/**
 * The reward you planned on your winning trades against what you kept. The
 * planned reward is the target you first set (before any move), so moving
 * the target never makes the gap look smaller.
 */
export function executionGap(trades: MirrorTrade[]): ExecutionGap | null {
  const rows = trades
    .filter((t) => t.pnl > 0)
    .map((t) => {
      const first = t.initialTakeProfit ?? t.takeProfit;
      const planned = plannedRR({ ...t, takeProfit: first });
      return { planned, kept: resultR(t) };
    })
    .filter((r): r is { planned: number; kept: number } => (r.planned ?? 0) > 0 && r.kept > 0);
  if (rows.length < MIN_GAP_TRADES) return null;
  const plannedR = rows.reduce((s, r) => s + r.planned, 0) / rows.length;
  const keptR = rows.reduce((s, r) => s + r.kept, 0) / rows.length;
  return { trades: rows.length, plannedR, keptR, share: keptR / plannedR };
}

/** Kept at least this share of the plan counts as following it through. */
const FOLLOWED_THROUGH = 0.9;
/** Under this share, most of the plan was left on the table. */
const LEFT_MOST = 0.5;

/** The gap in one honest sentence. */
export function gapLine(g: ExecutionGap): string {
  const plan = `${g.plannedR.toFixed(1)}R`;
  const kept = `${g.keptR.toFixed(1)}R`;
  if (g.share >= FOLLOWED_THROUGH)
    return `On your winners you planned ${plan} and kept ${kept} on average. You follow your plan through.`;
  const pct = Math.round(g.share * 100);
  if (g.share < LEFT_MOST)
    return `On your winners you planned ${plan} but kept only ${kept} on average: ${pct}% of your own plan. Most of the reward you aimed for was left on the table.`;
  return `On your winners you planned ${plan} and kept ${kept} on average: ${pct}% of your own plan.`;
}
