/**
 * Challenge rules for time nobody was watching live: replay the candles
 * minute by minute and find the first moment equity touched a loss limit,
 * like the firm's server, which watches every tick even with your laptop
 * off. Used by the app's catch-up (tab asleep, account not open) and by the
 * server's minute watcher (app closed). Pure: tested in replay.test.ts.
 *
 * Careful, like the firm: within a candle, each open trade is valued at the
 * candle's worst price for it (low for a buy, high for a sell). The day's
 * starting point and the trailing high use candle closes.
 */
import { firmDay, type ChallengePreset } from "./rules";

export type ReplayCandle = { time: number; open: number; high: number; low: number; close: number };

/** One trade over the window: open from `openedAt`, until `closedAt` (if it closed). */
export type ReplayTrade = {
  symbol: string;
  side: "buy" | "sell";
  openedAt: number;
  closedAt?: number;
  /**
   * Profit or loss if closed at this market price (spread and quote currency
   * included), at moment `at` (a cross pair's dollar rate depends on it).
   */
  pnlAt: (mid: number, at: number) => number;
};

export type ReplayDay = { dayKey?: string; dayBase?: number; high?: number };

export type Breach = {
  /** Start of the candle where it happened. */
  at: number;
  rule: "daily" | "max";
  floor: number;
  equity: number;
  /** The worst price of each market in that candle (where open trades close). */
  prices: Record<string, number>;
};

export function findBreach(o: {
  preset: ChallengePreset;
  startingBalance: number;
  /** Balance when the window starts. */
  balance: number;
  /** Closed-trade results inside the window (balance moves at `at`). */
  balanceSteps: { at: number; change: number }[];
  trades: ReplayTrade[];
  candles: Record<string, ReplayCandle[]>;
  barMs: number;
  from: number;
  to: number;
  day: ReplayDay;
}): { breach?: Breach; day: Required<ReplayDay> } {
  const start = o.startingBalance;
  const dailyAmt = (o.preset.dailyLossPct / 100) * start;
  const maxAmt = (o.preset.maxLossPct / 100) * start;
  let dayKey = o.day.dayKey;
  let dayBase = o.day.dayBase ?? start;
  let high = Math.max(o.day.high ?? start, start);

  const times = [...new Set(Object.values(o.candles).flatMap((cs) => cs.map((c) => c.time)))]
    .filter((t) => t + o.barMs > o.from && t < o.to)
    .sort((a, b) => a - b);
  const byTime: Record<string, Map<number, ReplayCandle>> = {};
  for (const [sym, cs] of Object.entries(o.candles))
    byTime[sym] = new Map(cs.map((c) => [c.time, c]));
  const lastClose: Record<string, number> = {};
  const dayEnd = o.preset.trailFrom === "day-end-balance";
  let prevEquity: number | undefined;

  for (const t of times) {
    const end = t + o.barMs;
    const balance =
      o.balance + o.balanceSteps.filter((s) => s.at < end).reduce((a, s) => a + s.change, 0);
    const open = o.trades.filter(
      (x) => x.openedAt < end && (x.closedAt === undefined || x.closedAt >= end),
    );
    // A new firm day (22:00 London): it starts from the higher of balance or equity then.
    const key = firmDay(t, o.preset);
    if (dayKey === undefined) dayKey = key;
    else if (key !== dayKey) {
      dayKey = key;
      // Equity Edge: higher of balance or equity. FTMO: the balance.
      dayBase =
        o.preset.dayBaseFrom === "balance" ? balance : Math.max(balance, prevEquity ?? balance);
      // FTMO's trailing line moves only at the day's end, with the balance.
      if (dayEnd) high = Math.max(high, balance);
    }
    let worst = balance;
    let closeEq = balance;
    const prices: Record<string, number> = {};
    for (const x of open) {
      const c = byTime[x.symbol]?.get(t);
      const bad = c ? (x.side === "buy" ? c.low : c.high) : lastClose[x.symbol];
      const close = c ? c.close : lastClose[x.symbol];
      if (bad === undefined || close === undefined) continue;
      prices[x.symbol] = bad;
      worst += x.pnlAt(bad, t);
      closeEq += x.pnlAt(close, t);
    }
    const dFloor = dayBase - dailyAmt;
    const mFloor = (o.preset.maxLossType === "trailing" ? Math.max(start, high) : start) - maxAmt;
    if (open.length && (worst <= mFloor + 1e-9 || worst <= dFloor + 1e-9)) {
      const rule = worst <= mFloor + 1e-9 ? "max" : "daily";
      return {
        breach: {
          at: t,
          rule,
          floor: Math.round((rule === "max" ? mFloor : dFloor) * 100) / 100,
          equity: Math.round(worst * 100) / 100,
          prices,
        },
        day: { dayKey, dayBase, high },
      };
    }
    for (const [sym, m] of Object.entries(byTime)) {
      const c = m.get(t);
      if (c) lastClose[sym] = c.close;
    }
    if (o.preset.trailFrom === "closed-balance") high = Math.max(high, balance);
    else if (!dayEnd) high = Math.max(high, balance, closeEq);
    prevEquity = closeEq;
  }
  return { day: { dayKey: dayKey ?? firmDay(o.to, o.preset), dayBase, high } };
}
