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
  /** Orders on a market stay locked until you've drawn on its chart today (your structure). */
  mapBeforeTrade?: boolean;
  /** "lock" = orders wait until you've mapped (missing = lock), "warn" = tell me, let me choose. */
  mapMode?: "lock" | "warn";
  /** Days you don't trade, 0 = Sunday ... 6 = Saturday (your local time). */
  daysOff?: number[];
  /** Hours you don't trade, from-to in your local time (22-7 wraps past midnight). */
  lockedHours?: { from: number; to: number } | null;
  /** Time off: no trading until the end of this day ("2026-12-24"). */
  offUntil?: string;
  /** The first visit of a day offers to review yesterday's trades first (missing = on). */
  reviewYesterday?: boolean;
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
  // Saved data can hold anything: names we don't know are ignored, never a crash.
  const known = sessions.filter((s) => Object.hasOwn(SESSION_HOURS, s));
  if (known.length === 0) return true;
  const h = new Date(ms).getUTCHours();
  return known.some((s) => h >= SESSION_HOURS[s][0] && h < SESSION_HOURS[s][1]);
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

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Is this hour inside a from-to window (22-7 wraps past midnight)? */
export function inHours(hour: number, w: { from: number; to: number }): boolean {
  if (w.from === w.to) return false;
  return w.from < w.to ? hour >= w.from && hour < w.to : hour >= w.from || hour < w.to;
}

/**
 * Why trading is locked right now by your own no-trade times, or undefined.
 * You chose these in Strategy, so they lock (and can be changed there any time).
 */
export function noTradeReason(
  risk: Pick<RiskControls, "daysOff" | "lockedHours" | "offUntil">,
  now: number,
): string | undefined {
  const d = new Date(now);
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (risk.offUntil && /^\d{4}-\d{2}-\d{2}$/.test(risk.offUntil) && today <= risk.offUntil)
    return `You're taking time off until ${new Date(`${risk.offUntil}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}. Enjoy it: the charts will be here.`;
  if (risk.daysOff?.includes(d.getDay()))
    return `${DAY_NAMES[d.getDay()]} is one of your days off. Rest is part of trading.`;
  const w = risk.lockedHours;
  if (w && inHours(d.getHours(), w))
    return `You don't trade between ${hourLabel(w.from)} and ${hourLabel(w.to)}. Your plan, your rule.`;
  return undefined;
}

/** Locked until you've mapped this market today (when you asked for it, in lock mode), or undefined. */
export function mapReason(
  risk: Pick<RiskControls, "mapBeforeTrade" | "mapMode">,
  mappedToday: boolean,
): string | undefined {
  if (!risk.mapBeforeTrade || risk.mapMode === "warn" || mappedToday) return undefined;
  return "Map your structure first: draw your key levels on this chart (highs, lows, zones or a trend line), then trading unlocks.";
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
  /** Have you drawn on this market's chart today? (only asked when "map before you trade" warns) */
  mappedToday?: boolean;
};

export type RuleIssue = {
  id: "risk" | "rr" | "stop" | "session" | "break" | "trades" | "loss" | "profit" | "map";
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
  if (risk.mapBeforeTrade && risk.mapMode === "warn" && o.mappedToday === false)
    issues.push({
      id: "map",
      level: "warn",
      text: "You haven't mapped this chart today. Mark your key levels first, so you trade your plan, not the move.",
    });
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
    // The number shown is the number judged: 1.996 reads "1 : 2", so it counts as 2.
    round(o.rewardRisk) < risk.minRewardRisk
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
