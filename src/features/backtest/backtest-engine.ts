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
 * of the backtest balance) divided by the distance to the stop.
 *
 * Costs are optional (backtest-costs.ts). With them, `half` is half the
 * candle's spread: exits are checked on the bid (buys) or ask (sells), entries
 * on the ask (buys) or bid (sells), and a trade's commission comes off its
 * result when it closes. With half = 0 and no commission, results are the
 * strategy's own.
 */
import { quoteToUsd } from "@/features/market/symbols";
import { shiftBar } from "./backtest-costs";
import { inSessions, SESSIONS, type SessionName } from "@/features/plan/plan-rules";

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
  /** Labels: the setup ("Breakout") and any mistakes ("Chased price"). */
  tags?: string[];
  /** Round-trip commission (dollars), charged when it closes. */
  commission?: number;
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
export function exitOn(
  t: BtOpen,
  mid: Bar,
  half = 0,
): { exit: number; reason: ExitReason } | undefined {
  const d = dir(t.side);
  // A buy closes at the bid (below the mid), a sell at the ask.
  const bar = shiftBar(mid, -d * half);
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
  const pnl = pnlOf(symbol, t, exit) - (t.commission ?? 0);
  return { ...t, exit, closedAt, reason, pnl, r: t.risk > 0 ? pnl / t.risk : 0 };
}

/**
 * Did this candle fill a waiting order, and at what price? A limit buys at or
 * below its price (sells at or above); a stop buys at or above (sells at or
 * below). A candle that opens past the price fills at its open.
 */
export function fillOn(p: BtPending, mid: Bar, half = 0): number | undefined {
  // A buy fills on the ask (above the mid), a sell on the bid.
  const bar = shiftBar(mid, dir(p.side) * half);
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
  /** Half the spread at this candle (0 = no costs). */
  half = 0,
): { open: BtOpen[]; closed: BtTrade[]; pending: BtPending[]; filled: BtOpen[] } {
  const still: BtOpen[] = [];
  const closed: BtTrade[] = [];
  for (const t of open) {
    // A trade can't close on the candle it opened on (it opened at that close).
    const hit = bar.time > t.openedAt ? exitOn(t, bar, half) : undefined;
    if (hit) closed.push(closeTrade(symbol, t, hit.exit, bar.time, hit.reason));
    else still.push(t);
  }
  const waiting: BtPending[] = [];
  const filled: BtOpen[] = [];
  for (const p of pending) {
    const price = bar.time > p.placedAt ? fillOn(p, bar, half) : undefined;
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
      tags: p.tags,
      commission: p.commission,
      entry: price,
      openedAt: bar.time,
    };
    filled.push(t);
    // Filled and stopped in the same candle? Count the stop (the cautious guess).
    // The stop is checked on the closing side: the bid for a buy, the ask for a sell.
    const worst = (p.side === "buy" ? bar.low : bar.high) - dir(p.side) * half;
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

// ---------------------------------------------------------------------------
// Monte Carlo: where could this strategy be after 100, 200, 300 more trades?
// ---------------------------------------------------------------------------

export type MonteCarlo = {
  /** Balance after each future trade (index 0 = today): 5th, 25th, 50th, 75th, 95th percentile. */
  bands: [number, number, number, number, number][];
  /** Share of runs that end above the starting balance (0-100). */
  profitChance: number;
  /** Share of runs that lose half the balance at some point (0-100). */
  halfLossChance: number;
  /** Typical (median) biggest drop from a high, in %. */
  medianDrawdownPct: number;
  /** Typical (median) longest losing streak. */
  medianLosingRun: number;
};

/**
 * Replay your results in a random order, many times. Each run picks future
 * trades from your own past R results (any of them, repeats allowed), sizes
 * them the way you do (a % of the balance, or fixed dollars) and tracks the
 * balance. Seeded, so the same trades always give the same picture.
 */
export function monteCarlo(
  rs: number[],
  opts: {
    start: number;
    riskPct: number;
    riskUsd?: number;
    trades: number;
    runs?: number;
    seed?: number;
  },
): MonteCarlo | undefined {
  if (!rs.length || opts.start <= 0) return undefined;
  const runs = opts.runs ?? 500;
  let seed = opts.seed ?? 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const paths: number[][] = [];
  const ends: number[] = [];
  const dds: number[] = [];
  const streaks: number[] = [];
  let halfLoss = 0;
  for (let k = 0; k < runs; k++) {
    let b = opts.start;
    let peak = b;
    let dd = 0;
    let run = 0;
    let longest = 0;
    let hitHalf = false;
    const path = [b];
    for (let i = 0; i < opts.trades; i++) {
      const r = rs[Math.floor(rand() * rs.length)];
      const risk = opts.riskUsd ?? (Math.max(0, b) * opts.riskPct) / 100;
      b += r * risk;
      path.push(b);
      peak = Math.max(peak, b);
      if (peak > 0) dd = Math.max(dd, ((peak - b) / peak) * 100);
      run = r < 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
      if (b <= opts.start / 2) hitHalf = true;
    }
    paths.push(path);
    ends.push(b);
    dds.push(dd);
    streaks.push(longest);
    if (hitHalf) halfLoss++;
  }
  const pct = (sorted: number[], q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const bands: MonteCarlo["bands"] = [];
  for (let i = 0; i <= opts.trades; i++) {
    const col = paths.map((p) => p[i]).sort((a, b) => a - b);
    bands.push([pct(col, 0.05), pct(col, 0.25), pct(col, 0.5), pct(col, 0.75), pct(col, 0.95)]);
  }
  const median = (v: number[]) =>
    pct(
      [...v].sort((a, b) => a - b),
      0.5,
    );
  return {
    bands,
    profitChance: (ends.filter((e) => e > opts.start).length / runs) * 100,
    halfLossChance: (halfLoss / runs) * 100,
    medianDrawdownPct: median(dds),
    medianLosingRun: median(streaks),
  };
}

// ---------------------------------------------------------------------------
// Tags: how each setup did, and which mistakes keep coming back
// ---------------------------------------------------------------------------

export const SETUP_TAGS = ["Breakout", "Pullback", "Reversal", "Range", "Trend follow", "News"];
export const MISTAKE_TAGS = [
  "Entered early",
  "Chased price",
  "No clear setup",
  "Moved my stop",
  "Closed too soon",
  "Revenge trade",
];
export const isMistake = (tag: string) => MISTAKE_TAGS.includes(tag);

export type TagStat = {
  tag: string;
  trades: number;
  winRate: number;
  avgR: number;
  /** Sum of R: what the tag earned or cost in total, in units of risk. */
  totalR: number;
  mistake: boolean;
};

/** Results per tag, biggest groups first. */
export function tagStats(trades: Pick<BtTrade, "r" | "pnl" | "tags">[]): TagStat[] {
  const by = new Map<string, { n: number; wins: number; r: number }>();
  for (const t of trades)
    for (const tag of new Set(t.tags ?? [])) {
      const g = by.get(tag) ?? { n: 0, wins: 0, r: 0 };
      g.n++;
      if (t.pnl > 0) g.wins++;
      g.r += t.r;
      by.set(tag, g);
    }
  return [...by]
    .map(([tag, g]) => ({
      tag,
      trades: g.n,
      winRate: (g.wins / g.n) * 100,
      avgR: g.r / g.n,
      totalR: g.r,
      mistake: isMistake(tag),
    }))
    .sort((a, b) => b.trades - a.trades || a.tag.localeCompare(b.tag));
}

// ---------------------------------------------------------------------------
// Sessions: does the strategy work better in London, New York or Asia?
// ---------------------------------------------------------------------------

export type SessionStat = {
  session: SessionName;
  trades: number;
  winRate: number;
  totalR: number;
};

/**
 * Results by the session each trade opened in (hours from the plan's
 * SESSION_HOURS, UTC). London and New York overlap from 12:00 to 16:00 UTC,
 * so a trade opened then counts in both. Sessions with no trades are left out.
 */
export function sessionStats(trades: Pick<BtTrade, "openedAt" | "pnl" | "r">[]): SessionStat[] {
  return SESSIONS.map((session) => {
    const mine = trades.filter((t) => inSessions(t.openedAt * 1000, [session]));
    return {
      session,
      trades: mine.length,
      winRate: mine.length ? (mine.filter((t) => t.pnl > 0).length / mine.length) * 100 : 0,
      totalR: mine.reduce((s, t) => s + t.r, 0),
    };
  }).filter((g) => g.trades > 0);
}
