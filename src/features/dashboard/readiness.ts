/**
 * "Ready for real money?": an honest check of your practice record, in plain
 * words. Pure functions (readiness.test.ts).
 *
 * Six things, each passed or not, each with what to do next:
 *   practice    50+ trades over 2+ months
 *   pressure    you graduated a Wild account to Apex (money that felt real)
 *   rules       9 in 10 of your last 50 trades kept every rule
 *   edge        your last 50 trades made money (profit factor 1.2+)
 *   drawdown    your account never fell 15% from a high
 *   luck        no single trade made more than half your profit
 *
 * Not financial advice: it only reads what you did in Jaguar.
 */
import type { TradeCheck } from "./jaguar-score";

const DAY = 86_400_000;
export const READY_TRADES = 50;
export const READY_DAYS = 60;
export const READY_RULES_PCT = 90;
export const READY_PF = 1.2;
export const READY_DD_PCT = 15;

type T = {
  pnl: number;
  openedAt: number;
  closedAt: number;
  side: "buy" | "sell";
  stopLoss: number;
  initialStopLoss?: number;
};

export type ReadyItem = {
  id: "practice" | "pressure" | "rules" | "edge" | "drawdown" | "luck";
  title: string;
  ok: boolean;
  /** Where you are, with numbers. */
  detail: string;
  /** What to do to pass it (only when not passed). */
  how?: string;
};

export type Readiness = {
  items: ReadyItem[];
  passed: number;
  verdict: "not-yet" | "close" | "ready";
  headline: string;
};

/** The stop ended further from entry than where it started. */
export function widenedStop(t: T): boolean {
  const s = t.initialStopLoss;
  if (s === undefined) return false;
  return t.side === "buy" ? t.stopLoss < s - 1e-12 : t.stopLoss > s + 1e-12;
}

/** A trade that kept every rule of its plan and never moved its stop further. */
export const cleanTrade = (c: { trade: T; issues: unknown[] }) =>
  c.issues.length === 0 && !widenedStop(c.trade);

/** Trades in a row (newest backwards) that kept every rule, and the best run. */
export function disciplineRun(checks: TradeCheck[]): { current: number; best: number } {
  let best = 0;
  let run = 0;
  for (const c of [...checks].sort((a, b) => a.trade.closedAt - b.trade.closedAt)) {
    run = cleanTrade(c) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function readiness(o: {
  checks: TradeCheck[];
  startingBalance: number;
  /** Did any of your Wild accounts graduate to Apex? */
  graduated: boolean;
  /** Is a Wild account running now (so "keep going" makes sense)? */
  wildRunning: boolean;
  now: number;
}): Readiness {
  const all = [...o.checks].sort((a, b) => a.trade.closedAt - b.trade.closedAt);
  const trades = all.map((c) => c.trade);
  const last = all.slice(-READY_TRADES);
  const items: ReadyItem[] = [];

  // 1. Practice
  const first = trades[0]?.openedAt;
  const days = first ? Math.floor((o.now - first) / DAY) : 0;
  items.push({
    id: "practice",
    title: "Enough practice",
    ok: trades.length >= READY_TRADES && days >= READY_DAYS,
    detail: `${trades.length} trade${trades.length === 1 ? "" : "s"} over ${days} day${days === 1 ? "" : "s"}.`,
    how: `Reach ${READY_TRADES} trades over at least ${READY_DAYS} days. A few good weeks can be luck; two months shows how you trade.`,
  });

  // 2. Pressure
  items.push({
    id: "pressure",
    title: "Traded money that felt real",
    ok: o.graduated,
    detail: o.graduated
      ? "You graduated a Wild account to Apex."
      : o.wildRunning
        ? "Your Wild account is still in its round."
        : "You haven't tried a Wild account yet.",
    how: o.wildRunning
      ? "Finish your Wild round and graduate to Apex. Locked money shows how you trade when it hurts."
      : "Start a Wild account on the Dashboard and graduate to Apex. Locked money shows how you trade when it hurts.",
  });

  // 3. Rules
  const clean = last.filter(cleanTrade).length;
  const rulesPct = last.length ? (clean / last.length) * 100 : 0;
  items.push({
    id: "rules",
    title: "You keep your rules",
    ok: last.length >= READY_TRADES && rulesPct >= READY_RULES_PCT,
    detail: last.length
      ? `${clean} of your last ${last.length} trades kept every rule (${Math.round(rulesPct)}%).`
      : "No trades yet.",
    how: `Keep every rule on at least ${READY_RULES_PCT}% of your last ${READY_TRADES} trades. With real money, the rules are what protect you.`,
  });

  // 4. Edge
  const lt = last.map((c) => c.trade);
  const gross = lt.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const lossSum = -lt.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0);
  const net = gross - lossSum;
  const pf = lossSum > 0 ? gross / lossSum : gross > 0 ? Infinity : 0;
  items.push({
    id: "edge",
    title: "You make money over many trades",
    ok: lt.length >= READY_TRADES && net > 0 && pf >= READY_PF,
    detail: lt.length
      ? `Your last ${lt.length} trades: ${net >= 0 ? "+" : "−"}${money(net)}, earning ${Number.isFinite(pf) ? pf.toFixed(2) : "every"} for each $1 lost.`
      : "No trades yet.",
    how: `Over ${READY_TRADES} trades, earn at least $${READY_PF.toFixed(2)} for every $1 you lose. Fees and slippage are bigger with real money.`,
  });

  // 5. Drawdown
  let balance = o.startingBalance;
  let peak = balance;
  let dd = 0;
  for (const t of trades) {
    balance += t.pnl;
    peak = Math.max(peak, balance);
    if (peak > 0) dd = Math.max(dd, ((peak - balance) / peak) * 100);
  }
  items.push({
    id: "drawdown",
    title: "Your losses stay small",
    ok: trades.length > 0 && dd < READY_DD_PCT,
    detail: trades.length
      ? `Your biggest fall from a high was ${dd.toFixed(1)}%.`
      : "No trades yet.",
    how: `Keep your biggest fall under ${READY_DD_PCT}%. Smaller risk per trade is the fix, not better entries.`,
  });

  // 6. Luck
  const allNet = trades.reduce((s, t) => s + t.pnl, 0);
  const best = trades.reduce((m, t) => Math.max(m, t.pnl), 0);
  const share = allNet > 0 ? (best / allNet) * 100 : 100;
  items.push({
    id: "luck",
    title: "Not one lucky trade",
    ok: allNet > 0 && share <= 50,
    detail:
      allNet > 0
        ? `Your best trade made ${Math.round(share)}% of all your profit.`
        : "You're not in profit overall yet.",
    how:
      allNet > 0
        ? "No single trade should make more than half your profit. Many steady wins beat one big one."
        : "Get into profit overall, from many trades rather than one.",
  });

  for (const i of items) if (i.ok) delete i.how;
  const passed = items.filter((i) => i.ok).length;
  const verdict = passed === items.length ? "ready" : passed >= 4 ? "close" : "not-yet";
  const headline =
    verdict === "ready"
      ? "Your record says you're ready to start small."
      : verdict === "close"
        ? `Getting close: ${passed} of ${items.length} passed.`
        : `Not yet: ${passed} of ${items.length} passed. Keep practising, it's free here.`;
  return { items, passed, verdict, headline };
}
