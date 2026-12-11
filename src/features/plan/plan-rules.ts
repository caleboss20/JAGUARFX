/**
 * Your guardrails: the risk rules YOU set for your own trading, checked in
 * plain English. Every trader trades differently, so every guardrail can be
 * switched off (0 = off), set to any value, and limits can either lock you
 * out or just warn you. Pure functions only,
 * unit-tested in plan-rules.test.ts.
 *
 * Two kinds of rules:
 *   - LIMITS for the day (max trades, daily loss): when hit, trading locks
 *     until tomorrow (the paper engine enforces these).
 *   - CHECKS on each order (risk, reward:risk, stop, session, losing streak):
 *     shown as warnings on the Trade screen, each with a fix where possible.
 */

export type SessionName = "Asia" | "London" | "New York";

/** Session hours in UTC (they overlap: London + New York 12:00-16:00). */
export const SESSION_HOURS: Record<SessionName, [number, number]> = {
  Asia: [0, 7],
  London: [7, 16],
  "New York": [12, 21],
};
export const SESSIONS = Object.keys(SESSION_HOURS) as SessionName[];

export type RiskControls = {
  /** Most % of the balance risked on one trade. 0 = off. */
  riskPerTradePct: number;
  /** Most trades in one day. 0 = off. */
  maxTradesPerDay: number;
  /** Most you can lose in one day, % of the starting balance. 0 = off. */
  dailyLossPct: number;
  /** When a daily limit is hit: "lock" = no more trades today, "warn" = tell me, let me choose. */
  limitMode: "lock" | "warn";
  /** Stop for the day after making this % of the starting balance. 0 / missing = off. */
  dailyProfitPct?: number;
  /** When the profit target is hit: "lock" = done for today, "warn" = tell me (default). */
  profitMode?: "lock" | "warn";
  /** Your own guardrails in your words (reminders on the Trade screen, e.g. "No trading on news days"). */
  custom: string[];
  /** Smallest reward : risk you accept (2 = make $2 for every $1 risked). 0 = off. */
  minRewardRisk: number;
  /** Take a break after this many losses in a row. 0 = off. */
  breakAfterLosses: number;
  /** How long that break lasts, in minutes. */
  breakMinutes: number;
  /** Only trade in these sessions. Empty = any time. */
  sessions: SessionName[];
  /** Every trade must have a stop loss. */
  requireStop: boolean;
  /**
   * Right after a loss, the Trade button goes lighter and asks "revenge trade,
   * or stay disciplined?" before the next order. Missing = on (plans saved
   * before 11 Dec 2026 get it too); switch it off in Strategy.
   */
  revengeCheck?: boolean;
  /** For how many minutes after a loss it asks, 1 to 15 (missing = REVENGE_MINUTES_DEFAULT). */
  revengeMinutes?: number;
};

export const DEFAULT_RISK: RiskControls = {
  riskPerTradePct: 1,
  maxTradesPerDay: 3,
  dailyLossPct: 3,
  minRewardRisk: 2,
  breakAfterLosses: 2,
  breakMinutes: 30,
  sessions: [],
  requireStop: true,
  limitMode: "lock",
  custom: [],
  revengeCheck: true,
};

/** Is this moment inside one of the chosen sessions? */
export function inSessions(ms: number, sessions: SessionName[]): boolean {
  if (sessions.length === 0) return true;
  const h = new Date(ms).getUTCHours();
  return sessions.some((s) => h >= SESSION_HOURS[s][0] && h < SESSION_HOURS[s][1]);
}

/** Losses in a row, counting back from the most recent closed trade. */
export function lossStreak(closed: { pnl: number; closedAt: number }[]): {
  count: number;
  lastLossAt?: number;
} {
  const newestFirst = [...closed].sort((a, b) => b.closedAt - a.closedAt);
  let count = 0;
  for (const t of newestFirst) {
    if (t.pnl > 0) break;
    count += 1;
  }
  return { count, lastLossAt: count ? newestFirst[0].closedAt : undefined };
}

/** How long after a loss the next order asks "revenge trade, or stay disciplined?" (you choose). */
export const REVENGE_MINUTES_CHOICES = [1, 3, 5, 10, 15];
export const REVENGE_MINUTES_DEFAULT = 15;

/** The window in ms: a saved choice from 1 to 15 minutes, or the default. */
export function revengeWindowMs(risk: Pick<RiskControls, "revengeMinutes">): number {
  const m = risk.revengeMinutes;
  const minutes =
    typeof m === "number" && m >= 1 && m <= 15 ? Math.round(m) : REVENGE_MINUTES_DEFAULT;
  return minutes * 60_000;
}

/**
 * The loss to ask about before the next trade (its close time, ms), or
 * undefined: the check is off, the last trade wasn't a loss, it was longer
 * ago than your window (revengeWindowMs), or you already answered for that loss.
 */
export function revengeCheckDue(
  risk: Pick<RiskControls, "revengeCheck" | "revengeMinutes">,
  closed: { pnl: number; closedAt: number }[],
  now: number,
  answeredLossAt: number,
): number | undefined {
  if (risk.revengeCheck === false || !closed.length) return undefined;
  const last = closed.reduce((a, b) => (b.closedAt > a.closedAt ? b : a));
  if (last.pnl >= 0) return undefined;
  if (now - last.closedAt > revengeWindowMs(risk)) return undefined;
  if (answeredLossAt >= last.closedAt) return undefined;
  return last.closedAt;
}

/** When the losing-streak break ends (ms), or undefined if there's no break now. */
export function breakEndsAt(
  risk: RiskControls,
  streak: { count: number; lastLossAt?: number },
  now: number,
): number | undefined {
  if (!risk.breakAfterLosses || streak.count < risk.breakAfterLosses || !streak.lastLossAt)
    return undefined;
  const end = streak.lastLossAt + risk.breakMinutes * 60_000;
  return end > now ? end : undefined;
}

export type OrderContext = {
  /** % of the balance this order risks. */
  riskPercent: number;
  /** Planned reward : risk (undefined = no target). */
  rewardRisk?: number;
  hasStop: boolean;
  now: number;
  tradesToday: number;
  /** Money lost today (positive number). */
  lossToday: number;
  /** Money made today, closed trades (positive number; 0 when down). */
  profitToday?: number;
  startingBalance: number;
  streak: { count: number; lastLossAt?: number };
};

export type RuleIssue = {
  id: "risk" | "rr" | "stop" | "session" | "break" | "trades" | "loss" | "profit";
  /** "stop" = a daily limit is hit (trading is locked); "warn" = breaks a rule, you can still choose. */
  level: "stop" | "warn";
  text: string;
  /** One-click fix: the risk % that fits the plan. */
  fixRiskPercent?: number;
};

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));

/** Every plan rule this order would break, most serious first. */
export function checkOrder(risk: RiskControls, o: OrderContext): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const limitLevel = risk.limitMode === "lock" ? "stop" : "warn";
  const lossLimit = (o.startingBalance * risk.dailyLossPct) / 100;
  if (lossLimit > 0 && o.lossToday >= lossLimit)
    issues.push({
      id: "loss",
      level: limitLevel,
      text: `You've hit your daily loss limit (${risk.dailyLossPct}%). Done for today: tomorrow is a fresh start.`,
    });
  const profitTarget = (o.startingBalance * (risk.dailyProfitPct ?? 0)) / 100;
  if (profitTarget > 0 && (o.profitToday ?? 0) >= profitTarget)
    issues.push({
      id: "profit",
      level: risk.profitMode === "lock" ? "stop" : "warn",
      text: `You've reached your daily profit target (+${risk.dailyProfitPct}%). Your plan says stop here and keep it. Tomorrow is a new day.`,
    });
  if (risk.maxTradesPerDay > 0 && o.tradesToday >= risk.maxTradesPerDay)
    issues.push({
      id: "trades",
      level: limitLevel,
      text: `You've taken ${o.tradesToday} of your ${risk.maxTradesPerDay} trades today. Your plan says that's enough.`,
    });
  const breakEnd = breakEndsAt(risk, o.streak, o.now);
  if (breakEnd)
    issues.push({
      id: "break",
      level: "warn",
      text: `${o.streak.count} losses in a row. Your plan says take a break: ${minutes(breakEnd - o.now)} min left.`,
    });
  if (risk.requireStop && !o.hasStop)
    issues.push({
      id: "stop",
      level: "warn",
      text: "No stop loss. Your plan says every trade needs one.",
    });
  if (risk.riskPerTradePct > 0 && o.riskPercent > risk.riskPerTradePct + 1e-9)
    issues.push({
      id: "risk",
      level: "warn",
      text: `This risks ${round(o.riskPercent)}% of your balance. Your plan says ${risk.riskPerTradePct}%.`,
      fixRiskPercent: risk.riskPerTradePct,
    });
  if (
    risk.minRewardRisk > 0 &&
    o.rewardRisk !== undefined &&
    o.rewardRisk < risk.minRewardRisk - 1e-9
  )
    issues.push({
      id: "rr",
      level: "warn",
      text: `Reward : risk is 1 : ${round(o.rewardRisk)}. Your plan wants at least 1 : ${risk.minRewardRisk}. Move your target further.`,
    });
  if (!inSessions(o.now, risk.sessions))
    issues.push({
      id: "session",
      level: "warn",
      text: `Outside your trading hours (${risk.sessions.join(", ")}).`,
    });
  return issues;
}

const round = (n: number) => Math.round(n * 100) / 100;
