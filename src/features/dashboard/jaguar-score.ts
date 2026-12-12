/**
 * The Jaguar Score: 0 to 100 for HOW you trade, not only what you made.
 *
 *   Discipline  30  trades that stayed inside your guardrails
 *   Plan        25  checklist ticked before entry, and "I followed my plan"
 *   Execution   20  stops kept where you set them, winners not cut short
 *   Results     15  average R and profit factor
 *   Review      10  how much of each trade's journal you filled in
 *
 * It is measured on your LAST 100 closed trades (a rolling window): once you
 * pass 100, the oldest trade drops off each time a new one closes, so the
 * score shows how you trade now, not months ago. It unlocks at 30 trades;
 * from 30 to 99 it is "provisional" (the sample is still small).
 *
 * Every number comes from what Jaguar already saves: the closed trades, the
 * plan snapshot taken at entry (journal capture) and your journal review.
 * Guardrail breaks are worked out after the fact with the same rules the
 * Trade screen checks before an order (checkOrder), as they stood when each
 * trade opened.
 *
 * Pure functions only, so every rule is unit-tested (jaguar-score.test.ts).
 */
import type { Capture, Execution, Review } from "@/features/journal/journal-store";
import { reviewProgress } from "@/features/journal/journal-store";
import { dayKey } from "@/features/journal/journal-stats";
import { plannedRR, resultR, riskUsd } from "@/features/journal/trade-story";
import {
  checkOrder,
  DEFAULT_RISK,
  lossStreak,
  type RiskControls,
  type RuleIssue,
} from "@/features/plan/plan-rules";
import { DEFAULT_GUARDRAILS } from "@/features/trade/paper-account";
import type { ClosedTrade } from "@/features/trade/paper-engine";

export const PARTS = {
  discipline: { label: "Discipline", max: 30 },
  plan: { label: "Plan", max: 25 },
  execution: { label: "Execution", max: 20 },
  results: { label: "Results", max: 15 },
  review: { label: "Review", max: 10 },
} as const;
export type PartId = keyof typeof PARTS;

/** The score looks at this many of your most recent closed trades. */
export const WINDOW = 100;
/** No score below this many trades: too little to say anything. */
export const UNLOCK_AT = 30;

export const LEVELS = [
  { name: "Cub", from: 0, text: "Learning the basics. Every trade inside your rules counts." },
  { name: "Prowler", from: 40, text: "The habits are forming. Keep them on every trade." },
  { name: "Hunter", from: 60, text: "Patient and consistent. You trade your plan." },
  { name: "Apex", from: 80, text: "Disciplined, prepared and honest with yourself." },
] as const;
export type LevelName = (typeof LEVELS)[number]["name"];

export function levelFor(score: number) {
  return [...LEVELS].reverse().find((l) => score >= l.from) ?? LEVELS[0];
}

export const RULE_LABELS: Record<RuleIssue["id"], string> = {
  loss: "Traded after the daily loss limit",
  trades: "Went over the trades-a-day limit",
  break: "Traded during a losing-streak break",
  stop: "Traded without a stop loss",
  risk: "Risked more than the plan allows",
  rr: "Reward : risk below the plan",
  session: "Traded outside your hours",
  profit: "Kept trading after the daily profit target",
  map: "Traded before mapping the chart",
};

export type ScoreInput = {
  /** Every closed trade of the account (needed for daily limits and streaks). */
  allTrades: ClosedTrade[];
  /** Only trades closed up to this moment count (ms). */
  to: number;
  startingBalance: number;
  captures: Readonly<Record<string, Capture>>;
  reviews: Readonly<Record<string, Review>>;
  /** Guardrails for a trade: the plan it was taken under, else the active plan's. */
  riskFor: (planId: string | undefined) => RiskControls;
};

export type TradeCheck = { trade: ClosedTrade; issues: RuleIssue[] };

export type Part = { id: PartId; label: string; max: number; points: number; tip: string };

export type JaguarScore = {
  /** 0-100, or undefined until UNLOCK_AT trades. */
  score?: number;
  level?: (typeof LEVELS)[number];
  /** Between UNLOCK_AT and WINDOW trades: shown, but the sample is still small. */
  provisional: boolean;
  /** Trades the score is based on (at most WINDOW). */
  trades: number;
  parts: Part[];
  /** The part with the most points to win, and how to win them. */
  focus?: Part & { gain: number };
  checks: TradeCheck[];
  /** How often each guardrail was broken, most first. */
  ruleBreaks: { id: RuleIssue["id"]; label: string; count: number }[];
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * The guardrails a trade broke, as things stood when it opened: trades
 * already taken that day, money already lost that day, the losing streak
 * before it, its risk %, reward : risk, stop and hour.
 */
export function checkTrade(
  t: ClosedTrade,
  allTrades: ClosedTrade[],
  startingBalance: number,
  risk: RiskControls,
): RuleIssue[] {
  const day = dayKey(t.openedAt);
  const before = allTrades.filter((o) => o.id !== t.id && o.closedAt <= t.openedAt);
  const tradesToday = allTrades.filter(
    (o) => o.id !== t.id && o.openedAt < t.openedAt && dayKey(o.openedAt) === day,
  ).length;
  const pnlToday = before.filter((o) => dayKey(o.closedAt) === day).reduce((s, o) => s + o.pnl, 0);
  const balance = startingBalance + before.reduce((s, o) => s + o.pnl, 0);
  const stop = t.initialStopLoss ?? t.stopLoss;
  const hasStop = Number.isFinite(stop) && stop > 0;
  let riskPercent = hasStop && balance > 0 ? (riskUsd(t) / balance) * 100 : 0;
  // Lot sizes round, so a trade sized to exactly the limit can land a hair
  // above it: within 5% of the limit counts as on the limit.
  if (risk.riskPerTradePct > 0 && riskPercent <= risk.riskPerTradePct * 1.05)
    riskPercent = Math.min(riskPercent, risk.riskPerTradePct);
  return checkOrder(risk, {
    riskPercent,
    rewardRisk: hasStop ? plannedRR(t) : undefined,
    hasStop,
    now: t.openedAt,
    tradesToday,
    lossToday: Math.max(0, -pnlToday),
    startingBalance,
    streak: lossStreak(before),
  });
}

const EXECUTION_GRADE: Record<Execution, number> = { Great: 1, Good: 0.8, Okay: 0.5, Poor: 0.2 };

/**
 * 0-1 for how a trade was carried out:
 * - stop moved further away than where it started: -0.5
 * - stopped out by the broker (margin): -0.5
 * - closed by hand in profit before even half the planned target: -0.3
 * Blended 50/50 with your own execution grade when you gave one.
 */
export function executionOf(t: ClosedTrade, review?: Review): number {
  let s = 1;
  const start = t.initialStopLoss;
  if (start !== undefined && start > 0 && t.stopLoss > 0) {
    const widened = t.side === "buy" ? t.stopLoss < start - 1e-12 : t.stopLoss > start + 1e-12;
    if (widened) s -= 0.5;
  }
  if (t.reason === "stop-out") s -= 0.5;
  const planned = plannedRR(t);
  if (t.reason === "manual" && t.pnl > 0 && planned !== undefined && resultR(t) < planned / 2)
    s -= 0.3;
  s = clamp01(s);
  const grade = review?.execution ? EXECUTION_GRADE[review.execution] : undefined;
  return grade === undefined ? s : (s + grade) / 2;
}

/**
 * 0-1 for following the plan on one trade: the share of checklist boxes
 * ticked at entry, blended 60/40 with your journal answer "Did you follow
 * your plan?" when you gave one. No plan active at entry = 0.
 */
export function planOf(capture?: Capture, review?: Review): number {
  const snap = capture?.plan;
  const ticked = snap ? (snap.total > 0 ? snap.ticked / snap.total : 1) : 0;
  if (review?.followedPlan === undefined) return ticked;
  return ticked * 0.6 + (review.followedPlan ? 1 : 0) * 0.4;
}

/** Check each trade against the guardrails of the plan it was taken under. */
export function checkTrades(
  trades: ClosedTrade[],
  input: Pick<ScoreInput, "allTrades" | "startingBalance" | "captures" | "riskFor">,
): TradeCheck[] {
  return trades.map((t) => ({
    trade: t,
    issues: checkTrade(
      t,
      input.allTrades,
      input.startingBalance,
      input.riskFor(input.captures[t.id]?.plan?.id),
    ),
  }));
}

/** How often each guardrail was broken, most first. */
export function countBreaks(checks: TradeCheck[]): JaguarScore["ruleBreaks"] {
  const counts = new Map<RuleIssue["id"], number>();
  for (const c of checks) for (const i of c.issues) counts.set(i.id, (counts.get(i.id) ?? 0) + 1);
  return [...counts.entries()]
    .map(([id, count]) => ({ id, label: RULE_LABELS[id], count }))
    .sort((a, b) => b.count - a.count);
}

export function computeScore(input: ScoreInput): JaguarScore {
  const { allTrades, to, captures, reviews } = input;
  // The last WINDOW trades closed up to `to`, oldest first.
  const trades = allTrades
    .filter((t) => t.closedAt <= to)
    .sort((a, b) => a.closedAt - b.closedAt)
    .slice(-WINDOW);

  const checks = checkTrades(trades, input);
  const ruleBreaks = countBreaks(checks);

  if (trades.length < UNLOCK_AT)
    return {
      provisional: true,
      trades: trades.length,
      parts: (Object.keys(PARTS) as PartId[]).map((id) => ({
        id,
        ...PARTS[id],
        points: 0,
        tip: "",
      })),
      checks,
      ruleBreaks,
    };

  const clean = checks.filter((c) => c.issues.length === 0).length / checks.length;
  const plan = avg(trades.map((t) => planOf(captures[t.id], reviews[t.id])));
  const execution = avg(trades.map((t) => executionOf(t, reviews[t.id])));

  const rs = trades.map(resultR);
  const avgR = avg(rs);
  const wins = trades.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const losses = -trades.filter((t) => t.pnl < 0).reduce((s, t) => s + t.pnl, 0);
  const pf = losses > 0 ? wins / losses : wins > 0 ? 3 : 0;
  // Avg R from -0.5 (0) to +0.5 (full), profit factor from 0.5 (0) to 2 (full).
  const results = clamp01((avgR + 0.5) / 1) * (10 / 15) + clamp01((pf - 0.5) / 1.5) * (5 / 15);

  const review = avg(
    trades.map((t) => {
      const r = reviews[t.id];
      if (!r) return 0;
      const p = reviewProgress(r);
      return p.done / p.total;
    }),
  );

  const topBreak = ruleBreaks[0];
  const tips: Record<PartId, string> = {
    discipline: topBreak
      ? `Most often: ${topBreak.label.toLowerCase()} (${topBreak.count}x). Let the Trade screen's warnings stop you.`
      : "Every trade stayed inside your guardrails. Keep it that way.",
    plan:
      plan < 0.99
        ? 'Tick your plan\'s checklist before every entry, and answer "Did you follow your plan?" in the journal.'
        : "You traded your plan on every trade.",
    execution:
      execution < 0.99
        ? "Leave your stop where you set it and let winners reach your target."
        : "Clean execution: stops kept, targets respected.",
    results:
      results < 0.99
        ? "Aim for an average above +0.5R: smaller losses, targets at least 2x your risk."
        : "Your average trade earns well over its risk.",
    review:
      review < 0.99
        ? "Open each trade in the journal and answer its questions: feelings, setup, mistakes."
        : "Every trade reviewed. That's how habits change.",
  };

  const share: Record<PartId, number> = { discipline: clean, plan, execution, results, review };
  const parts: Part[] = (Object.keys(PARTS) as PartId[]).map((id) => ({
    id,
    ...PARTS[id],
    points: Math.round(share[id] * PARTS[id].max * 10) / 10,
    tip: tips[id],
  }));
  const score = Math.round(parts.reduce((s, p) => s + p.points, 0));
  const focusPart = [...parts].sort((a, b) => b.max - b.points - (a.max - a.points))[0];
  const gain = Math.round(focusPart.max - focusPart.points);

  return {
    score,
    level: levelFor(score),
    provisional: trades.length < WINDOW,
    trades: trades.length,
    parts,
    focus: gain >= 1 ? { ...focusPart, gain } : undefined,
    checks,
    ruleBreaks,
  };
}

/**
 * What the Trade screen enforces when no plan is active: Jaguar's safe
 * defaults (DEFAULT_GUARDRAILS in paper-account.ts) and nothing else.
 */
export const NO_PLAN_RISK: RiskControls = {
  ...DEFAULT_RISK,
  riskPerTradePct: DEFAULT_GUARDRAILS.maxRiskPerTradePercent,
  maxTradesPerDay: DEFAULT_GUARDRAILS.maxTradesPerDay,
  dailyLossPct: DEFAULT_GUARDRAILS.dailyLossPercent,
  minRewardRisk: 0,
  breakAfterLosses: 0,
  sessions: [],
  requireStop: false,
  custom: [],
};

/**
 * Guardrails for a trade: those of the plan it was taken under (saved at
 * entry), else Jaguar's defaults, as the Trade screen applied them then.
 */
export function riskLookup(
  plans: { id: string; risk: RiskControls }[],
): (planId: string | undefined) => RiskControls {
  return (planId) => (planId && plans.find((p) => p.id === planId)?.risk) || NO_PLAN_RISK;
}
