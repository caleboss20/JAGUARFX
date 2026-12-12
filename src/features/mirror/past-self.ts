/**
 * You against your past self: your last 30 days next to the 30 before
 * (Mirror). Comparison with other traders is the thief of joy; the only fair
 * comparison is you, a month ago. Pure functions, tested in past-self.test.ts.
 */
import { resultR } from "@/features/journal/trade-story";
import { ruleBreaks } from "./discipline-curve";
import type { MirrorReview, MirrorTrade } from "./mirror";

const DAY = 86_400_000;
/** Each period is this many days. */
export const PERIOD_DAYS = 30;
/** Fewer trades than this in either period, and there's nothing fair to compare. */
export const MIN_TRADES_EACH = 3;

export type PeriodStats = {
  trades: number;
  /** Share of trades that kept your rules (discipline-curve.ts), 0 to 1. */
  keptRules: number;
  /** Average result in R. */
  avgR: number;
  /** Share of trades that made money, 0 to 1. */
  winRate: number;
  net: number;
};

export type Metric = {
  id: "rules" | "avgR" | "winRate" | "net";
  label: string;
  then: number;
  now: number;
  /** "better", "worse" or "same" for you (higher is better for all four). */
  change: "better" | "worse" | "same";
};

/** One period's numbers; `broken` holds the trades that broke a rule. */
function stats(trades: MirrorTrade[], broken: ReadonlyMap<string, unknown>): PeriodStats {
  const n = trades.length;
  return {
    trades: n,
    keptRules: n ? trades.filter((t) => !broken.has(t.id)).length / n : 0,
    avgR: n ? trades.reduce((s, t) => s + resultR(t), 0) / n : 0,
    winRate: n ? trades.filter((t) => t.pnl > 0).length / n : 0,
    net: trades.reduce((s, t) => s + t.pnl, 0),
  };
}

/** How big a change must be before it counts, per metric. */
const SAME_WITHIN: Record<Metric["id"], number> = {
  rules: 0.02,
  avgR: 0.05,
  winRate: 0.02,
  net: 1,
};

/** The two periods side by side (null until both have enough trades). */
export function pastSelf(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview>,
  now: number,
): { then: PeriodStats; now: PeriodStats; metrics: Metric[] } | null {
  const span = PERIOD_DAYS * DAY;
  const recent = trades.filter((t) => t.closedAt > now - span && t.closedAt <= now);
  const before = trades.filter((t) => t.closedAt > now - 2 * span && t.closedAt <= now - span);
  if (recent.length < MIN_TRADES_EACH || before.length < MIN_TRADES_EACH) return null;
  // Rules are judged over all your trades together, so "usual risk" is the same yardstick.
  const broken = ruleBreaks([...before, ...recent], reviews);
  const a = stats(before, broken);
  const b = stats(recent, broken);
  const metric = (id: Metric["id"], label: string, then: number, now: number): Metric => ({
    id,
    label,
    then,
    now,
    change: Math.abs(now - then) < SAME_WITHIN[id] ? "same" : now > then ? "better" : "worse",
  });
  return {
    then: a,
    now: b,
    metrics: [
      metric("rules", "Trades that kept your rules", a.keptRules, b.keptRules),
      metric("avgR", "Average result", a.avgR, b.avgR),
      metric("winRate", "Win rate", a.winRate, b.winRate),
      metric("net", "Net result", a.net, b.net),
    ],
  };
}

/** One honest sentence about the change, rules first: they're what you control. */
export function pastSelfLine(metrics: Metric[]): string {
  const rules = metrics.find((m) => m.id === "rules")!;
  const net = metrics.find((m) => m.id === "net")!;
  if (rules.change === "better")
    return net.change === "worse"
      ? "You kept your rules more than a month ago, even though the money was worse. That's progress the money hasn't caught up with yet."
      : "You kept your rules more than a month ago. That's the progress that lasts.";
  if (rules.change === "worse")
    return net.change === "better"
      ? "You made more than a month ago but kept your rules less. Profit from broken rules doesn't last: look at which ones slipped."
      : "You kept your rules less than a month ago. Start there, not with the money.";
  return "About as disciplined as a month ago. Pick one rule to keep better this month.";
}
