/**
 * Mirror's two lines: what you actually made, and what you would have made by
 * following your own rules. Pure functions, tested in discipline-curve.test.ts.
 *
 * A trade breaks your rules when Jaguar can see it did (a revenge trade, a
 * stop moved further away, far more risk than you usually take) or when your
 * own journal says so (you answered "No" to "Did you follow your plan?", or
 * tagged a mistake). On the disciplined line:
 *
 *   - a trade whose only broken rule is a widened stop loses just the 1R you
 *     first planned, because that's what keeping the stop would have cost;
 *   - any other rule-breaking trade is left out (you wouldn't have taken it),
 *     wins included: the line tells the truth both ways.
 *
 * Trades that kept the rules count the same on both lines.
 */
import { riskUsd } from "@/features/journal/trade-story";
import { revengeTrades, type MirrorReview, type MirrorTrade } from "./mirror";
import { widened } from "./mistakes";

export type RuleBreak = "revenge" | "stop" | "size" | "plan" | "mistake";

/** Plain words for each broken rule (labels in Mirror). */
export const RULE_BREAK_WORDS: Record<RuleBreak, string> = {
  revenge: "Traded again within 15 minutes of a loss",
  stop: "Moved the stop further away",
  size: "Took far more risk than usual",
  plan: "Your journal says you broke your plan",
  mistake: "You tagged a mistake in the journal",
};

/** Risk this many times your usual (median) risk counts as too much. */
export const OVERSIZE_FACTOR = 2;
/** The usual risk needs at least this many trades with a known risk. */
const MIN_FOR_USUAL_RISK = 5;

/** The median of the known risks (0 when there are too few to say). */
function usualRisk(trades: MirrorTrade[]): number {
  const risks = trades
    .map(riskUsd)
    .filter((r) => r > 0)
    .sort((a, b) => a - b);
  if (risks.length < MIN_FOR_USUAL_RISK) return 0;
  const mid = Math.floor(risks.length / 2);
  return risks.length % 2 ? risks[mid] : (risks[mid - 1] + risks[mid]) / 2;
}

/** Every rule each trade broke (trades that kept the rules are left out). */
export function ruleBreaks(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): Map<string, RuleBreak[]> {
  const revenge = revengeTrades(trades);
  const usual = usualRisk(trades);
  const out = new Map<string, RuleBreak[]>();
  for (const t of trades) {
    const broke: RuleBreak[] = [];
    const review = reviews[t.id];
    if (revenge.has(t.id)) broke.push("revenge");
    if (widened(t)) broke.push("stop");
    if (usual > 0 && riskUsd(t) > usual * OVERSIZE_FACTOR) broke.push("size");
    if (review?.followedPlan === false) broke.push("plan");
    if ((review?.mistakes ?? []).some((m) => m && m !== "None")) broke.push("mistake");
    if (broke.length) out.set(t.id, broke);
  }
  return out;
}

/** What a trade adds to the disciplined line. */
function disciplinedPnl(t: MirrorTrade, broke: RuleBreak[] | undefined): number {
  if (!broke) return t.pnl;
  // Only a widened stop: keeping it would have lost the planned 1R (or less, if it lost less).
  if (broke.length === 1 && broke[0] === "stop") return Math.max(t.pnl, -riskUsd(t));
  return 0;
}

export type CurvePoint = {
  /** When the trade closed (ms). */
  at: number;
  /** Running total of what you made. */
  real: number;
  /** Running total following your rules. */
  disciplined: number;
};

/**
 * One broken rule: on how many trades, and what it cost against keeping the
 * rules (the disciplined line minus what you made on those trades; below zero
 * means it paid). A trade that broke two rules counts under both.
 */
export type RuleRow = { rule: RuleBreak; trades: number; cost: number };

export type DisciplineCurve = {
  points: CurvePoint[];
  /** What you made in all. */
  real: number;
  /** What following your rules would have made. */
  disciplined: number;
  /** Trades that broke at least one rule. */
  broken: number;
  /** How often each rule was broken and what it cost, costliest first. */
  byRule: RuleRow[];
};

/** The two running totals, oldest trade first. */
export function disciplineCurve(
  trades: MirrorTrade[],
  reviews: Record<string, MirrorReview> = {},
): DisciplineCurve {
  const breaks = ruleBreaks(trades, reviews);
  const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const points: CurvePoint[] = [];
  const byRule = new Map<RuleBreak, RuleRow>();
  let real = 0;
  let disciplined = 0;
  for (const t of sorted) {
    const broke = breaks.get(t.id);
    const kept = disciplinedPnl(t, broke);
    real += t.pnl;
    disciplined += kept;
    for (const rule of broke ?? []) {
      const row = byRule.get(rule) ?? { rule, trades: 0, cost: 0 };
      row.trades += 1;
      row.cost += kept - t.pnl;
      byRule.set(rule, row);
    }
    points.push({ at: t.closedAt, real, disciplined });
  }
  return {
    points,
    real,
    disciplined,
    broken: breaks.size,
    byRule: [...byRule.values()].sort((a, b) => b.cost - a.cost || b.trades - a.trades),
  };
}

/** Under a dollar apart counts as no difference. */
const SAME_WITHIN_USD = 1;

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const made = (n: number) => `${n >= 0 ? "made" : "lost"} ${money(n)}`;

/** The verdict in one honest sentence. */
export function curveVerdict(c: DisciplineCurve): string {
  if (!c.points.length) return "No closed trades yet.";
  if (!c.broken) return "You kept your own rules on every trade, so the two lines are the same.";
  const gap = c.disciplined - c.real;
  const n = `${c.broken} trade${c.broken === 1 ? "" : "s"}`;
  if (Math.abs(gap) < SAME_WITHIN_USD)
    return `You broke your rules on ${n}, and it made no real difference this time. It won't always be that kind.`;
  if (gap > 0)
    return `Breaking your rules on ${n} cost you ${money(gap)}. Following your own plan, you'd have ${made(c.disciplined)}; you ${made(c.real)}.`;
  return `Breaking your rules on ${n} paid ${money(-gap)} this time. That is luck, not an edge: the same habits are what blow accounts.`;
}
