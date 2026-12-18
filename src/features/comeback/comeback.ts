/**
 * The comeback plan: a calm way back after a blown account.
 *
 * A "setback" is a Wild or Apex account that was blown, or a prop-firm
 * challenge that failed, in the last SETBACK_WINDOW_MS. For it, Jaguar:
 *
 *   1. names what most likely did it, from that account's own trades
 *      (setbackCauses: no stop, one huge loss, sizing up after losses,
 *      too many trades in a day, risk per trade far too high);
 *   2. suggests a smaller risk for the next COMEBACK_TRADES trades
 *      (comebackRisk: half what you risked, between 0.25% and 1%);
 *   3. counts those trades as you go (comebackProgress), and which kept
 *      to the plan (a stop, and the risk at or under the plan's).
 *
 * Advice only: nothing is locked, the plan can be dismissed, and its risk is
 * a suggestion the order ticket offers in one click (comeback-note.tsx).
 * Pure functions, tested in comeback.test.ts.
 */
import { riskUsd } from "@/features/journal/trade-story";
import type { ClosedTrade, PaperAccountInfo } from "@/features/trade/paper-engine";

const DAY = 86_400_000;

/** A setback offers a comeback plan for this long. */
export const SETBACK_WINDOW_MS = 14 * DAY;
/** How many trades the comeback plan asks you to take at the smaller risk. */
export const COMEBACK_TRADES = 10;
/** The suggested risk stays between these (% of the balance per trade). */
export const COMEBACK_RISK_MIN = 0.25;
export const COMEBACK_RISK_MAX = 1;
/** Without enough trades to measure, the suggestion is this. */
export const COMEBACK_RISK_DEFAULT = 0.5;
/** Risk per trade above this (% of the balance) is named as a cause. */
const HIGH_RISK_PCT = 2;
/** Lot sizes round, so a trade within 5% of the plan's risk counts as on it. */
const RISK_ROUNDING = 1.05;

export type SetbackKind = "wild" | "apex" | "challenge";

export type Setback = {
  accountId: string;
  accountName: string;
  kind: SetbackKind;
  /** When it was blown or failed (ms). */
  at: number;
};

/** The most recent blown Wild/Apex account or failed challenge, if it's recent. */
export function latestSetback(accounts: readonly PaperAccountInfo[], now: number): Setback | null {
  let best: Setback | null = null;
  for (const a of accounts) {
    const found: Setback[] = [];
    if (a.wild?.blownAt)
      found.push({
        accountId: a.id,
        accountName: a.name,
        kind: a.wild.apex ? "apex" : "wild",
        at: a.wild.blownAt,
      });
    if (a.challenge?.failedAt)
      found.push({
        accountId: a.id,
        accountName: a.name,
        kind: "challenge",
        at: a.challenge.failedAt,
      });
    for (const s of found)
      if (Number.isFinite(s.at) && s.at <= now && now - s.at <= SETBACK_WINDOW_MS)
        if (!best || s.at > best.at) best = s;
  }
  return best;
}

/** One likely cause, in plain words, with how much of the losses it explains. */
export type SetbackCause = {
  id: "no-stop" | "one-big-loss" | "size-up" | "busy-day" | "high-risk";
  text: string;
  /** Dollars lost to it (used to rank; 0 when it isn't a dollar amount). */
  lostUsd: number;
};

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayText = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const hasStop = (t: ClosedTrade) => {
  const stop = t.initialStopLoss ?? t.stopLoss;
  return Number.isFinite(stop) && stop > 0;
};

/** Each trade's risk as % of the balance it opened with (undefined without a stop). */
function riskPercents(byClose: ClosedTrade[], startingBalance: number) {
  return byClose.map((t) => {
    const before = byClose.filter((o) => o.closedAt <= t.openedAt && o.id !== t.id);
    const balance = startingBalance + before.reduce((s, o) => s + o.pnl, 0);
    const usd = riskUsd(t);
    return hasStop(t) && balance > 0 && usd > 0 ? (usd / balance) * 100 : undefined;
  });
}

/**
 * What most likely blew the account, most damaging first (at most 3).
 * Measured on the account's own closed trades; imported trades are left out.
 */
export function setbackCauses(
  closed: readonly ClosedTrade[],
  startingBalance: number,
): SetbackCause[] {
  const trades = closed.filter((t) => !t.imported).sort((a, b) => a.closedAt - b.closedAt);
  const losers = trades.filter((t) => t.pnl < 0);
  const totalLost = losers.reduce((s, t) => s - t.pnl, 0);
  if (totalLost <= 0) return [];
  const causes: SetbackCause[] = [];

  const noStop = losers.filter((t) => !hasStop(t));
  if (noStop.length) {
    const lost = noStop.reduce((s, t) => s - t.pnl, 0);
    causes.push({
      id: "no-stop",
      lostUsd: lost,
      text: `${noStop.length === 1 ? "1 losing trade" : `${noStop.length} losing trades`} had no stop loss and lost ${money(lost)} between them.`,
    });
  }

  const biggest = losers.reduce((a, b) => (b.pnl < a.pnl ? b : a), losers[0]);
  const share = -biggest.pnl / totalLost;
  // A trade without a stop is already named above: say it once.
  if (losers.length > 1 && share >= 0.25 && hasStop(biggest))
    causes.push({
      id: "one-big-loss",
      lostUsd: -biggest.pnl,
      text: `One trade on ${dayText(biggest.closedAt)} lost ${money(biggest.pnl)}: ${Math.round(share * 100)}% of everything this account lost.`,
    });

  // Sizing up: a trade risking at least twice the losing trade just before it.
  const sizedUp = trades.filter((t, i) => {
    const prev = trades[i - 1];
    // Without a stop the risk has no limit, so "twice as big" can't be measured.
    if (!prev || prev.pnl >= 0 || t.pnl >= 0 || !hasStop(prev) || !hasStop(t)) return false;
    const was = riskUsd(prev);
    const now = riskUsd(t);
    return was > 0 && now >= 2 * was;
  });
  if (sizedUp.length) {
    const lost = sizedUp.reduce((s, t) => s - t.pnl, 0);
    causes.push({
      id: "size-up",
      lostUsd: lost,
      text: `${sizedUp.length === 1 ? "Once" : `${sizedUp.length} times`}, right after a loss, the next trade was at least twice as big and lost too (${money(lost)}).`,
    });
  }

  // The worst day by losses, when it was also a busy one.
  const days = new Map<string, { n: number; pnl: number; at: number }>();
  for (const t of trades) {
    const d = days.get(dayOf(t.openedAt)) ?? { n: 0, pnl: 0, at: t.openedAt };
    days.set(dayOf(t.openedAt), { n: d.n + 1, pnl: d.pnl + t.pnl, at: d.at });
  }
  const counts = [...days.values()].map((d) => d.n).sort((a, b) => a - b);
  const typical = counts[Math.floor((counts.length - 1) / 2)];
  const worst = [...days.values()].reduce((a, b) => (b.pnl < a.pnl ? b : a));
  if (worst.pnl < 0 && worst.n >= 5 && worst.n >= 2 * typical && -worst.pnl >= 0.3 * totalLost)
    causes.push({
      id: "busy-day",
      lostUsd: -worst.pnl,
      text: `On ${dayText(worst.at)} you took ${worst.n} trades (usually ${typical}) and lost ${money(worst.pnl)} that day.`,
    });

  const pcts = riskPercents(trades, startingBalance).filter((p): p is number => p !== undefined);
  const avg = pcts.length ? pcts.reduce((s, p) => s + p, 0) / pcts.length : 0;
  if (avg > HIGH_RISK_PCT)
    causes.push({
      id: "high-risk",
      lostUsd: 0,
      text: `Your trades risked ${avg.toFixed(1)}% of the balance on average. At that size a few losses in a row take a big bite; 1% or less gives you room to be wrong.`,
    });

  // Dollar causes by size; the risk-size cause last (it explains the rest).
  return causes
    .sort((a, b) => (a.id === "high-risk" ? 1 : b.id === "high-risk" ? -1 : b.lostUsd - a.lostUsd))
    .slice(0, 3);
}

/** The suggested risk per trade for the comeback: half what you risked, kept between 0.25% and 1%. */
export function comebackRisk(closed: readonly ClosedTrade[], startingBalance: number): number {
  const trades = closed.filter((t) => !t.imported).sort((a, b) => a.closedAt - b.closedAt);
  const pcts = riskPercents(trades, startingBalance).filter((p): p is number => p !== undefined);
  if (pcts.length < 3) return COMEBACK_RISK_DEFAULT;
  const avg = pcts.reduce((s, p) => s + p, 0) / pcts.length;
  const half = Math.round((avg / 2) * 20) / 20; // to the nearest 0.05%
  return Math.min(COMEBACK_RISK_MAX, Math.max(COMEBACK_RISK_MIN, half));
}

/** The plan as saved once you start it (comeback-store.ts). */
export type ComebackPlan = {
  /** The setback it answers (its `at`): a newer setback offers a new plan. */
  setbackAt: number;
  startedAt: number;
  riskPct: number;
};

export type ComebackProgress = {
  /** Trades closed since the plan started (up to COMEBACK_TRADES). */
  done: number;
  /** Of those, the ones with a stop and the risk at or under the plan's. */
  kept: number;
  finished: boolean;
};

/** How far along the plan is, from the trades closed since it started. */
export function comebackProgress(
  plan: ComebackPlan,
  closed: readonly ClosedTrade[],
  startingBalance: number,
): ComebackProgress {
  const all = closed.filter((t) => !t.imported).sort((a, b) => a.closedAt - b.closedAt);
  const pcts = riskPercents(all, startingBalance);
  const since = all
    .map((t, i) => ({ t, pct: pcts[i] }))
    .filter(({ t }) => t.openedAt >= plan.startedAt)
    .slice(0, COMEBACK_TRADES);
  const kept = since.filter(
    ({ pct }) => pct !== undefined && pct <= plan.riskPct * RISK_ROUNDING,
  ).length;
  return { done: since.length, kept, finished: since.length >= COMEBACK_TRADES };
}

/** Is this order's risk above the plan's (beyond lot rounding)? */
export function overComebackRisk(plan: ComebackPlan, riskPercent: number | undefined): boolean {
  return riskPercent !== undefined && riskPercent > plan.riskPct * RISK_ROUNDING;
}

/** "Wild account", "Apex account", "challenge": for sentences. */
export function setbackWord(kind: SetbackKind): string {
  return kind === "challenge" ? "challenge" : kind === "apex" ? "Apex account" : "Wild account";
}
