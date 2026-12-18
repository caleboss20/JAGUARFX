/**
 * The consistency score: 0 to 100 for how STEADY you trade, the way prop
 * firms mean it. Different from the Jaguar Score (which asks whether you
 * kept your rules): this asks whether your trading looks the same from one
 * trade and one day to the next.
 *
 *   Steady size  50  each trade risks about the same share of the balance
 *                    (how far risk % spreads around its average; a trade
 *                    without a stop counts as unsteady)
 *   No lucky day 50  your best day isn't most of your profit (prop firms
 *                    such as FTMO's 1-Step pay out only when the best day is
 *                    50% of the profit or less)
 *
 * Measured on the last WINDOW closed trades of the account. Until you're in
 * profit there's no "best day share", so the score is the steady-size part
 * alone, scaled to 100, and says so. Pure: tested in consistency.test.ts.
 */
import { dayKey } from "@/features/journal/journal-stats";
import { riskUsd } from "@/features/journal/trade-story";
import type { ClosedTrade } from "@/features/trade/paper-engine";

/** The score looks at your last this-many closed trades. */
export const CONSISTENCY_WINDOW = 30;
/** It says nothing until there are this many trades, over at least MIN_DAYS days. */
export const CONSISTENCY_MIN_TRADES = 10;
export const CONSISTENCY_MIN_DAYS = 3;

/** Risk % spread (standard deviation / average): at or under this is fully steady... */
const STEADY_SPREAD = 0.2;
/** ...and at or over this, not steady at all. */
const UNSTEADY_SPREAD = 1;
/** Best day's share of the profit: at or under this is full points... */
const EVEN_DAY_SHARE = 0.3;
/** ...and at or over this, none. */
const LUCKY_DAY_SHARE = 0.8;
const PART_MAX = 50;

/** Points for a value between a full-points end and a no-points end (linear). */
function scale(value: number, full: number, none: number) {
  const t = (value - full) / (none - full);
  return PART_MAX * Math.min(1, Math.max(0, 1 - t));
}

export type Consistency = {
  /** 0 to 100. */
  score: number;
  trades: number;
  size: {
    points: number;
    /** Most trades risked between these (% of the balance), the middle half. */
    typicalLow: number;
    typicalHigh: number;
    /** Trades without a stop loss, in the window. */
    noStop: number;
  };
  /** null until the window is in profit. */
  day: { points: number; bestDayShare: number; bestDay: string } | null;
};

/** The consistency score for an account, or null with too few trades to say. */
export function consistencyScore(
  closed: readonly ClosedTrade[],
  startingBalance: number,
): Consistency | null {
  const all = closed.filter((t) => !t.imported).sort((a, b) => a.closedAt - b.closedAt);
  const recent = all.slice(-CONSISTENCY_WINDOW);
  const days = new Set(recent.map((t) => dayKey(t.closedAt)));
  if (recent.length < CONSISTENCY_MIN_TRADES || days.size < CONSISTENCY_MIN_DAYS) return null;

  // Each trade's risk as % of the balance it opened with.
  const pcts: number[] = [];
  let noStop = 0;
  for (const t of recent) {
    const stop = t.initialStopLoss ?? t.stopLoss;
    const before = all.filter((o) => o.closedAt <= t.openedAt && o.id !== t.id);
    const balance = startingBalance + before.reduce((s, o) => s + o.pnl, 0);
    const usd = riskUsd(t);
    if (!(Number.isFinite(stop) && stop > 0) || !(usd > 0) || !(balance > 0)) noStop++;
    else pcts.push((usd / balance) * 100);
  }
  let sizePoints = 0;
  let typicalLow = 0;
  let typicalHigh = 0;
  if (pcts.length >= 2) {
    const avg = pcts.reduce((s, p) => s + p, 0) / pcts.length;
    const sd = Math.sqrt(pcts.reduce((s, p) => s + (p - avg) ** 2, 0) / pcts.length);
    // Trades without a stop pull the part down by their share.
    sizePoints = scale(sd / avg, STEADY_SPREAD, UNSTEADY_SPREAD) * (pcts.length / recent.length);
    const sorted = [...pcts].sort((a, b) => a - b);
    typicalLow = sorted[Math.floor((sorted.length - 1) * 0.25)];
    typicalHigh = sorted[Math.ceil((sorted.length - 1) * 0.75)];
  }

  const byDay = new Map<string, number>();
  for (const t of recent)
    byDay.set(dayKey(t.closedAt), (byDay.get(dayKey(t.closedAt)) ?? 0) + t.pnl);
  const profit = [...byDay.values()].reduce((s, p) => s + p, 0);
  let day: Consistency["day"] = null;
  if (profit > 0) {
    const [bestDay, best] = [...byDay].reduce((a, b) => (b[1] > a[1] ? b : a));
    const share = best / profit;
    day = { points: scale(share, EVEN_DAY_SHARE, LUCKY_DAY_SHARE), bestDayShare: share, bestDay };
  }

  const score = day ? sizePoints + day.points : sizePoints * 2;
  return {
    score: Math.round(score),
    trades: recent.length,
    size: { points: Math.round(sizePoints), typicalLow, typicalHigh, noStop },
    day: day && { ...day, points: Math.round(day.points) },
  };
}
