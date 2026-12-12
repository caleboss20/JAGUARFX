/**
 * Stop out while nobody watched (the server's minute watcher, server-watch.ts).
 *
 * Live, the engine closes the biggest losing trade when MARGIN LEVEL (equity
 * divided by the margin open trades hold) falls below 50%, like a regulated
 * broker (paper-engine.ts stopOut). With the tab closed, the server replays
 * candles instead: this finds the first candle where the level fell below
 * that line, reading each open trade at its candle's worst price (the
 * cautious choice, as findBreach does for challenge limits), and which trade
 * the broker closes there. Pure: tested in stop-out-replay.test.ts.
 */
import type { ReplayCandle, ReplayTrade } from "@/features/challenge/replay";

export type StopOutTrade = ReplayTrade & {
  id: string;
  /** Margin this trade holds while open, in dollars, at moment `at`. */
  marginAt: (at: number) => number;
};

export type StopOutHit = {
  /** Start of the candle where the level fell below the line. */
  at: number;
  /** The trade the broker closes: the biggest loser then. */
  id: string;
  /** Where it closes: its market's worst price in that candle. */
  price: number;
};

export function findStopOut(o: {
  /** Balance when the window starts. */
  balance: number;
  /** Closed-trade results inside the window (balance moves at `at`). */
  balanceSteps: { at: number; change: number }[];
  trades: StopOutTrade[];
  candles: Record<string, ReplayCandle[]>;
  barMs: number;
  from: number;
  to: number;
  /** The margin level that triggers it (paper-engine's STOP_OUT_LEVEL). */
  level: number;
}): StopOutHit | undefined {
  const times = [...new Set(Object.values(o.candles).flatMap((cs) => cs.map((c) => c.time)))]
    .filter((t) => t + o.barMs > o.from && t < o.to)
    .sort((a, b) => a - b);
  const byTime: Record<string, Map<number, ReplayCandle>> = {};
  for (const [sym, cs] of Object.entries(o.candles))
    byTime[sym] = new Map(cs.map((c) => [c.time, c]));
  const lastClose: Record<string, number> = {};

  for (const t of times) {
    const end = t + o.barMs;
    const balance =
      o.balance + o.balanceSteps.filter((s) => s.at < end).reduce((a, s) => a + s.change, 0);
    const open = o.trades.filter(
      (x) => x.openedAt < end && (x.closedAt === undefined || x.closedAt >= end),
    );
    let equity = balance;
    let margin = 0;
    let worst: { id: string; price: number; pnl: number } | undefined;
    for (const x of open) {
      const c = byTime[x.symbol]?.get(t);
      const bad = c ? (x.side === "buy" ? c.low : c.high) : lastClose[x.symbol];
      if (bad === undefined) continue;
      const pnl = x.pnlAt(bad, t);
      const held = x.marginAt(t);
      // A trade that can't be valued yet is never closed on a guess (as live).
      if (!Number.isFinite(pnl) || !Number.isFinite(held)) continue;
      equity += pnl;
      margin += held;
      if (!worst || pnl < worst.pnl) worst = { id: x.id, price: bad, pnl };
    }
    if (worst && margin > 0 && equity / margin < o.level)
      return { at: t, id: worst.id, price: worst.price };
    for (const [sym, m] of Object.entries(byTime)) {
      const c = m.get(t);
      if (c) lastClose[sym] = c.close;
    }
  }
  return undefined;
}
