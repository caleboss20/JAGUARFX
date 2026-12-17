/**
 * Guardrail locks while the tab is closed.
 *
 * With "lock" chosen in your plan, reaching today's loss limit, your
 * trades-per-day cap or a locked profit target stops waiting orders from
 * filling in the app (lockReason in paper-engine.ts). The server's minute
 * watcher (server-watch.ts) only sees the account, not your plan or your
 * time zone. So each time the app saves the account it writes these limits
 * and the bounds of your day into it (`dayGuard`), and the server applies the
 * same check at the moment each order would fill. A stop the server closes
 * counts too, so a loss it books can lock the next fill, as in the app.
 *
 * The orders are held, never cancelled, like in the app. Once your day is
 * over (`until`) the guard no longer applies: a new day resets the limits.
 * Pure: tested in fill-hold.test.ts.
 */

/** Today's locking limits, written by the app into the saved account. */
export type DayGuard = {
  /** Start and end of the trader's local day (ms). */
  dayStart: number;
  until: number;
  /** Dollars of closed loss that lock trading (omitted = no loss lock). */
  lossLimit?: number;
  /** Trades opened today that lock trading (omitted = no cap). */
  maxTrades?: number;
  /** Dollars of closed profit that lock trading (omitted = no profit lock). */
  profitTarget?: number;
};

type Trades = {
  positions: { openedAt: number }[];
  closed: { openedAt: number; closedAt: number; pnl: number }[];
};

/** The limits the app locks on (see dailyLimits); undefined when nothing locks. */
export function dayGuardFor(
  limits: {
    locks: boolean;
    lossLimit: number;
    maxTrades: number;
    profitLocks: boolean;
    profitTarget: number;
  },
  now: number,
): DayGuard | undefined {
  const finite = (n: number) => (Number.isFinite(n) ? n : undefined);
  const lossLimit = limits.locks ? finite(limits.lossLimit) : undefined;
  const maxTrades = limits.locks ? finite(limits.maxTrades) : undefined;
  const profitTarget = limits.profitLocks ? finite(limits.profitTarget) : undefined;
  if (lossLimit === undefined && maxTrades === undefined && profitTarget === undefined)
    return undefined;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return {
    dayStart: start.getTime(),
    until: end.getTime(),
    ...(lossLimit !== undefined ? { lossLimit } : {}),
    ...(maxTrades !== undefined ? { maxTrades } : {}),
    ...(profitTarget !== undefined ? { profitTarget } : {}),
  };
}

/** Are waiting orders held at `at`, by the guard the app saved? */
export function fillsHeld(s: Trades & { dayGuard?: DayGuard }, at: number): boolean {
  const g = s.dayGuard;
  if (!g || at < g.dayStart || at >= g.until) return false;
  const closedToday = s.closed.filter((t) => t.closedAt >= g.dayStart && t.closedAt <= at);
  const realized = closedToday.reduce((sum, t) => sum + t.pnl, 0);
  if (g.lossLimit !== undefined && -realized >= g.lossLimit) return true;
  if (g.profitTarget !== undefined && realized >= g.profitTarget) return true;
  if (g.maxTrades !== undefined) {
    const opened = [...s.positions, ...s.closed].filter(
      (t) => t.openedAt >= g.dayStart && t.openedAt <= at,
    ).length;
    if (opened >= g.maxTrades) return true;
  }
  return false;
}
