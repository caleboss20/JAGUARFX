/**
 * The backtester's maths: pure functions, tested in backtest-engine.test.ts.
 *
 * A backtest replays past candles one at a time. You open practice trades at
 * the last revealed close (always with a stop), and each new candle checks
 * them against its high and low:
 *
 *   - the stop is checked first when one candle touches both stop and target
 *     (the cautious assumption: we can't see inside the candle);
 *   - a candle that opens past the stop or target (a gap) fills at its open.
 *
 * Size comes from the stop, like the Trade screen: the amount you risk (a %
 * of the backtest balance) divided by the distance to the stop. No fees or
 * spread, so results are the strategy's own.
 */
import { quoteToUsd } from "@/features/market/symbols";

export type Bar = { time: number; open: number; high: number; low: number; close: number };
export type Side = "buy" | "sell";

export type BtOpen = {
  id: string;
  side: Side;
  entry: number;
  stop: number;
  target?: number;
  size: number;
  /** Dollars at risk when it opened (1R). */
  risk: number;
  /** Candle time (UNIX seconds) it opened on. */
  openedAt: number;
  /** Why you took it, in your own words. */
  note?: string;
};

export type ExitReason = "target" | "stop" | "manual";

/** An order waiting for price: a limit (better price) or stop (breakout) entry. */
export type BtPending = Omit<BtOpen, "entry" | "openedAt"> & {
  type: "limit" | "stop";
  price: number;
  /** Candle time (UNIX seconds) it was placed on. */
  placedAt: number;
};

export type BtTrade = BtOpen & {
  exit: number;
  closedAt: number;
  reason: ExitReason;
  pnl: number;
  r: number;
};

const dir = (s: Side) => (s === "buy" ? 1 : -1);

/** Is the stop on the losing side of the entry (below a buy, above a sell)? */
export function stopValid(side: Side, entry: number, stop: number): boolean {
  return Number.isFinite(stop) && stop > 0 && (entry - stop) * dir(side) > 0;
}

/** Size that loses exactly `riskUsd` at the stop. */
export function sizeFor(symbol: string, riskUsd: number, entry: number, stop: number): number {
  const perUnit = Math.abs(entry - stop) * quoteToUsd(symbol, stop);
  return perUnit > 0 ? riskUsd / perUnit : 0;
}

/** Target `rr` times the stop distance away (e.g. 2 = 1:2). */
export function targetFor(side: Side, entry: number, stop: number, rr: number): number {
  return entry + dir(side) * Math.abs(entry - stop) * rr;
}

export function pnlOf(symbol: string, t: Pick<BtOpen, "side" | "entry" | "size">, exit: number) {
  return (exit - t.entry) * dir(t.side) * t.size * quoteToUsd(symbol, exit);
}

/** Did this candle close the trade? Stop first; gaps fill at the candle's open. */
export function exitOn(t: BtOpen, bar: Bar): { exit: number; reason: ExitReason } | undefined {
  const d = dir(t.side);
  // Price beyond a level, in the trade's direction: + for a buy above, + for a sell below.
  const past = (price: number, level: number) => (price - level) * d;
  if (past(bar.open, t.stop) <= 0) return { exit: bar.open, reason: "stop" };
  if (t.target !== undefined && past(bar.open, t.target) >= 0)
    return { exit: bar.open, reason: "target" };
  const worst = d > 0 ? bar.low : bar.high;
  const best = d > 0 ? bar.high : bar.low;
  if (past(worst, t.stop) <= 0) return { exit: t.stop, reason: "stop" };
  if (t.target !== undefined && past(best, t.target) >= 0)
    return { exit: t.target, reason: "target" };
  return undefined;
}

export function closeTrade(
  symbol: string,
  t: BtOpen,
  exit: number,
  closedAt: number,
  reason: ExitReason,
): BtTrade {
  const pnl = pnlOf(symbol, t, exit);
  return { ...t, exit, closedAt, reason, pnl, r: t.risk > 0 ? pnl / t.risk : 0 };
}

/**
 * Did this candle fill a waiting order, and at what price? A limit buys at or
 * below its price (sells at or above); a stop buys at or above (sells at or
 * below). A candle that opens past the price fills at its open.
 */
export function fillOn(p: BtPending, bar: Bar): number | undefined {
  const up = (p.side === "buy") === (p.type === "stop"); // fills when price rises to it
  if (up) {
    if (bar.open >= p.price) return bar.open;
    if (bar.high >= p.price) return p.price;
  } else {
    if (bar.open <= p.price) return bar.open;
    if (bar.low <= p.price) return p.price;
  }
  return undefined;
}

/** Run one revealed candle against the open trades and waiting orders. */
export function stepBar(
  symbol: string,
  open: BtOpen[],
  bar: Bar,
  pending: BtPending[] = [],
): { open: BtOpen[]; closed: BtTrade[]; pending: BtPending[]; filled: BtOpen[] } {
  const still: BtOpen[] = [];
  const closed: BtTrade[] = [];
  for (const t of open) {
    // A trade can't close on the candle it opened on (it opened at that close).
    const hit = bar.time > t.openedAt ? exitOn(t, bar) : undefined;
    if (hit) closed.push(closeTrade(symbol, t, hit.exit, bar.time, hit.reason));
    else still.push(t);
  }
  const waiting: BtPending[] = [];
  const filled: BtOpen[] = [];
  for (const p of pending) {
    const price = bar.time > p.placedAt ? fillOn(p, bar) : undefined;
    if (price === undefined) {
      waiting.push(p);
      continue;
    }
    const t: BtOpen = {
      id: p.id,
      side: p.side,
      stop: p.stop,
      target: p.target,
      size: p.size,
      risk: p.risk,
      note: p.note,
      entry: price,
      openedAt: bar.time,
    };
    filled.push(t);
    // Filled and stopped in the same candle? Count the stop (the cautious guess).
    const worst = p.side === "buy" ? bar.low : bar.high;
    if ((worst - p.stop) * dir(p.side) <= 0)
      closed.push(closeTrade(symbol, t, p.stop, bar.time, "stop"));
    else still.push(t);
  }
  return { open: still, closed, pending: waiting, filled };
}

export type BtStats = {
  trades: number;
  wins: number;
  winRate?: number;
  netPnl: number;
  balance: number;
  avgR?: number;
  profitFactor?: number;
  /** Biggest fall from a high point of the balance, in % of that high. */
  maxDrawdownPct: number;
  longestLosingRun: number;
  /** Balance after each trade, starting with the opening balance. */
  curve: number[];
};

export function statsOf(trades: BtTrade[], startBalance: number): BtStats {
  const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const curve = [startBalance];
  let peak = startBalance;
  let maxDd = 0;
  let run = 0;
  let longest = 0;
  for (const t of sorted) {
    const b = curve[curve.length - 1] + t.pnl;
    curve.push(b);
    peak = Math.max(peak, b);
    if (peak > 0) maxDd = Math.max(maxDd, ((peak - b) / peak) * 100);
    run = t.pnl < 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const wins = sorted.filter((t) => t.pnl > 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = -sorted.filter((t) => t.pnl < 0).reduce((s, t) => s + t.pnl, 0);
  const n = sorted.length;
  return {
    trades: n,
    wins: wins.length,
    winRate: n ? (wins.length / n) * 100 : undefined,
    netPnl: curve[curve.length - 1] - startBalance,
    balance: curve[curve.length - 1],
    avgR: n ? sorted.reduce((s, t) => s + t.r, 0) / n : undefined,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : undefined,
    maxDrawdownPct: maxDd,
    longestLosingRun: longest,
    curve,
  };
}
