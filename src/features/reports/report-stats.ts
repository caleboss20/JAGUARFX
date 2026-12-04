/**
 * The numbers behind the Reports page. Pure functions (unit-tested in
 * report-stats.test.ts): every figure a serious trader looks for, each one
 * also said in plain words on the page.
 *
 *   overview      net, win rate, profit factor, expectancy, payoff, drawdown,
 *                 streaks, costs, best / worst trade and day
 *   groupBy       the same figures for any slice: market, side, hour,
 *                 weekday, hold time, exit, setup grade, plan, mistake, feeling
 *   heatmap       weekday x hour grid of results
 *   insights      the strongest edge and the biggest leak, in a sentence
 */
import { dayKey } from "@/features/journal/journal-stats";
import { resultR, type StoryTrade } from "@/features/journal/trade-story";

export type ReportTrade = StoryTrade & {
  id: string;
  symbol: string;
  fees?: number;
  swap?: number;
};

export type Overview = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  net: number;
  grossProfit: number;
  grossLoss: number;
  /** Gross profit / gross loss (Infinity with no losses, 0 with no wins). */
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  /** Average win / average loss (how much a win pays against a loss). */
  payoff: number;
  /** Average result per trade, in money. */
  expectancy: number;
  /** Average result per trade, in R (trades with a known 1R only). */
  expectancyR: number;
  /** How many trades had a known 1R (a stop loss). */
  withR: number;
  best: number;
  worst: number;
  maxWinStreak: number;
  maxLossStreak: number;
  /** Biggest fall from a high, in money and as % of that high. */
  maxDrawdown: number;
  maxDrawdownPct: number;
  /** Commission + swap paid (negative = a cost). */
  costs: number;
  tradingDays: number;
  greenDays: number;
  bestDay?: { day: string; net: number };
  worstDay?: { day: string; net: number };
  avgHoldWin: number;
  avgHoldLoss: number;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const byClose = (a: ReportTrade, b: ReportTrade) => a.closedAt - b.closedAt;
const hasR = (t: ReportTrade) => Math.abs(t.entry - (t.initialStopLoss ?? t.stopLoss)) > 0;

/** Longest runs of wins and of losses, in closing order. */
export function streaks(trades: ReportTrade[]): { maxWin: number; maxLoss: number } {
  let maxWin = 0;
  let maxLoss = 0;
  let w = 0;
  let l = 0;
  for (const t of [...trades].sort(byClose)) {
    if (t.pnl > 0) {
      w++;
      l = 0;
    } else {
      l++;
      w = 0;
    }
    maxWin = Math.max(maxWin, w);
    maxLoss = Math.max(maxLoss, l);
  }
  return { maxWin, maxLoss };
}

/** The deepest fall from a running high of the balance (trades only). */
export function maxDrawdown(trades: ReportTrade[], startingBalance: number) {
  let balance = startingBalance;
  let peak = startingBalance;
  let worst = 0;
  let worstPct = 0;
  for (const t of [...trades].sort(byClose)) {
    balance += t.pnl;
    peak = Math.max(peak, balance);
    const dd = peak - balance;
    if (dd > worst) worst = dd;
    if (peak > 0) worstPct = Math.max(worstPct, (dd / peak) * 100);
  }
  return { amount: worst, pct: worstPct };
}

export function overview(trades: ReportTrade[], startingBalance: number): Overview {
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossProfit = sum(wins.map((t) => t.pnl));
  const grossLoss = -sum(losses.map((t) => t.pnl));
  const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
  const avgWin = avg(wins.map((t) => t.pnl));
  const avgLoss = avg(losses.map((t) => t.pnl));
  const rTrades = trades.filter(hasR);
  const days = new Map<string, number>();
  for (const t of trades) days.set(dayKey(t.closedAt), (days.get(dayKey(t.closedAt)) ?? 0) + t.pnl);
  const dayList = [...days.entries()].map(([day, net]) => ({ day, net }));
  const s = streaks(trades);
  const dd = maxDrawdown(trades, startingBalance);
  const held = (t: ReportTrade) => Math.max(0, t.closedAt - t.openedAt);
  return {
    trades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    net: grossProfit - grossLoss,
    grossProfit,
    grossLoss,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    avgWin,
    avgLoss,
    payoff: avgLoss < 0 ? avgWin / -avgLoss : avgWin > 0 ? Infinity : 0,
    expectancy: avg(trades.map((t) => t.pnl)),
    expectancyR: avg(rTrades.map(resultR)),
    withR: rTrades.length,
    best: trades.reduce((m, t) => Math.max(m, t.pnl), trades.length ? -Infinity : 0),
    worst: trades.reduce((m, t) => Math.min(m, t.pnl), trades.length ? Infinity : 0),
    maxWinStreak: s.maxWin,
    maxLossStreak: s.maxLoss,
    maxDrawdown: dd.amount,
    maxDrawdownPct: dd.pct,
    costs: sum(trades.map((t) => -(t.fees ?? 0) + (t.swap ?? 0))),
    tradingDays: days.size,
    greenDays: dayList.filter((d) => d.net > 0).length,
    bestDay: dayList.length ? dayList.reduce((a, b) => (b.net > a.net ? b : a)) : undefined,
    worstDay: dayList.length ? dayList.reduce((a, b) => (b.net < a.net ? b : a)) : undefined,
    avgHoldWin: avg(wins.map(held)),
    avgHoldLoss: avg(losses.map(held)),
  };
}

export type Group = {
  key: string;
  label: string;
  trades: number;
  wins: number;
  winRate: number;
  net: number;
  /** Average result per trade (money). */
  avg: number;
  /** Average R (trades with a known 1R). */
  avgR: number;
  profitFactor: number;
};

/**
 * The figures for each slice. `keysOf` may give several keys (a trade with
 * two mistakes counts in both) or none (left out). `order` fixes the row
 * order (e.g. Monday to Sunday); otherwise rows are sorted by trade count.
 */
export function groupBy(
  trades: ReportTrade[],
  keysOf: (t: ReportTrade) => string | string[] | null | undefined,
  labelOf: (key: string) => string = (k) => k,
  order?: string[],
): Group[] {
  const map = new Map<string, ReportTrade[]>();
  for (const t of trades) {
    const k = keysOf(t);
    const keys = k === null || k === undefined ? [] : Array.isArray(k) ? k : [k];
    for (const key of keys) {
      const list = map.get(key);
      if (list) list.push(t);
      else map.set(key, [t]);
    }
  }
  const rows = [...map.entries()].map(([key, ts]) => {
    const wins = ts.filter((t) => t.pnl > 0);
    const gp = sum(wins.map((t) => t.pnl));
    const gl = -sum(ts.filter((t) => t.pnl <= 0).map((t) => t.pnl));
    const rs = ts.filter(hasR).map(resultR);
    return {
      key,
      label: labelOf(key),
      trades: ts.length,
      wins: wins.length,
      winRate: (wins.length / ts.length) * 100,
      net: gp - gl,
      avg: (gp - gl) / ts.length,
      avgR: rs.length ? sum(rs) / rs.length : 0,
      profitFactor: gl > 0 ? gp / gl : gp > 0 ? Infinity : 0,
    };
  });
  if (order) return order.filter((k) => map.has(k)).map((k) => rows.find((r) => r.key === k)!);
  return rows.sort((a, b) => b.trades - a.trades || b.net - a.net);
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
/** Monday = 0 ... Sunday = 6, in your own time zone. */
export const weekdayOf = (ms: number) => (new Date(ms).getDay() + 6) % 7;
export const hourOf = (ms: number) => new Date(ms).getHours();

/** "09:00" for hour 9. */
export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export const HOLD_BUCKETS = [
  { key: "a", label: "Under 5 min", max: 5 * 60_000 },
  { key: "b", label: "5 to 30 min", max: 30 * 60_000 },
  { key: "c", label: "30 min to 2 h", max: 2 * 3_600_000 },
  { key: "d", label: "2 to 8 h", max: 8 * 3_600_000 },
  { key: "e", label: "8 h to 1 day", max: 24 * 3_600_000 },
  { key: "f", label: "1 to 7 days", max: 7 * 24 * 3_600_000 },
  { key: "g", label: "Over a week", max: Infinity },
] as const;

export function holdBucket(t: ReportTrade): string {
  const held = Math.max(0, t.closedAt - t.openedAt);
  return HOLD_BUCKETS.find((b) => held < b.max)!.key;
}

/** Results by weekday (rows, Monday first) and hour (columns), by when trades OPENED. */
export function heatmap(trades: ReportTrade[]) {
  const cells = WEEKDAYS.map(() => Array.from({ length: 24 }, () => ({ trades: 0, net: 0 })));
  for (const t of trades) {
    const c = cells[weekdayOf(t.openedAt)][hourOf(t.openedAt)];
    c.trades++;
    c.net += t.pnl;
  }
  const maxAbs = Math.max(0, ...cells.flat().map((c) => Math.abs(c.net)));
  return { cells, maxAbs };
}

export type Insight = { tone: "good" | "bad"; title: string; text: string };

/**
 * The few things worth saying out loud: the best and worst slices that have
 * enough trades to mean something (at least 5, and 10% of all trades).
 */
export function insights(slices: { name: string; groups: Group[] }[], total: number): Insight[] {
  const min = Math.max(5, Math.ceil(total * 0.1));
  const all = slices.flatMap((s) =>
    s.groups.filter((g) => g.trades >= min).map((g) => ({ ...g, slice: s.name })),
  );
  if (!all.length) return [];
  const best = all.reduce((a, b) => (b.net > a.net ? b : a));
  const worst = all.reduce((a, b) => (b.net < a.net ? b : a));
  const out: Insight[] = [];
  const pct = (n: number) => `${Math.round(n)}%`;
  if (best.net > 0)
    out.push({
      tone: "good",
      title: `Your edge: ${best.slice} ${best.label}`,
      text: `${best.trades} trades, ${pct(best.winRate)} won. Do more of this.`,
    });
  if (worst.net < 0 && worst !== best)
    out.push({
      tone: "bad",
      title: `Your leak: ${worst.slice} ${worst.label}`,
      text: `${worst.trades} trades, ${pct(worst.winRate)} won. Cut it, or trade it smaller.`,
    });
  return out;
}
