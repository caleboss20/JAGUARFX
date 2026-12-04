/**
 * The dashboard's numbers: the period picker, key figures and the balance
 * curve. Pure functions, unit-tested in dashboard-stats.test.ts.
 */
import { holdTimes } from "@/features/journal/journal-stats";
import { resultR } from "@/features/journal/trade-story";
import type { ClosedTrade } from "@/features/trade/paper-engine";

export const PERIODS = ["Today", "7D", "30D", "90D", "All"] as const;
export type Period = (typeof PERIODS)[number];

const DAY = 86_400_000;

/** Start of the period (ms). "Today" starts at local midnight; "All" at 0. */
export function periodStart(p: Period, now: number): number {
  if (p === "All") return 0;
  if (p === "Today") {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  const days = p === "7D" ? 7 : p === "30D" ? 30 : 90;
  return now - days * DAY;
}

export type KeyFigures = {
  trades: number;
  netPnl: number;
  /** 0-100, undefined with no trades. */
  winRate?: number;
  avgR?: number;
  /** Gross wins / gross losses; Infinity when nothing was lost. */
  profitFactor?: number;
  /** Time in trades (ms): total, average, winners vs losers on average. */
  timeTotal: number;
  timeAvg: number;
  timeWinAvg: number;
  timeLossAvg: number;
};

export function keyFigures(trades: ClosedTrade[]): KeyFigures {
  if (trades.length === 0) return { trades: 0, netPnl: 0, ...holdTimes([]) };
  const netPnl = trades.reduce((s, t) => s + t.pnl, 0);
  const wins = trades.filter((t) => t.pnl > 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = -trades.filter((t) => t.pnl < 0).reduce((s, t) => s + t.pnl, 0);
  return {
    trades: trades.length,
    netPnl,
    winRate: (wins.length / trades.length) * 100,
    avgR: trades.reduce((s, t) => s + resultR(t), 0) / trades.length,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : undefined,
    ...holdTimes(trades),
  };
}

export type CurvePoint = { time: number; balance: number };

/**
 * Balance after each closed trade, starting from the balance the period
 * began with (so a 7D curve starts where the account stood 7 days ago).
 */
export function balanceCurve(
  allTrades: ClosedTrade[],
  startingBalance: number,
  from: number,
  now: number,
  /** Deposits (+) and withdrawals (-), for imported history: they move the balance too. */
  cashFlows: { at: number; amount: number }[] = [],
): CurvePoint[] {
  const events = [
    ...allTrades.map((t) => ({ time: t.closedAt, amount: t.pnl })),
    ...cashFlows.map((f) => ({ time: f.at, amount: f.amount })),
  ].sort((a, b) => a.time - b.time);
  let balance = startingBalance;
  for (const e of events) if (e.time < from) balance += e.amount;
  const firstInPeriod = events.find((e) => e.time >= from)?.time;
  const points: CurvePoint[] = [{ time: from > 0 ? from : (firstInPeriod ?? now) - 1, balance }];
  for (const e of events) {
    if (e.time < from) continue;
    balance += e.amount;
    points.push({ time: e.time, balance });
  }
  points.push({ time: now, balance });
  return points;
}
