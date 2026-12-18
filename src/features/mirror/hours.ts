/**
 * Your best and worst hours, and a second opinion before an order: both
 * read only from your own closed trades. Advice, never a block.
 * Pure: tested in hours.test.ts.
 */
type T = { symbol: string; side: "buy" | "sell"; openedAt: number; pnl: number };

export type HourStat = { hour: number; trades: number; wins: number; pnl: number };

/** Results by the hour you opened the trade (your local time). */
export function hourStats(trades: T[]): HourStat[] {
  const out: HourStat[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    trades: 0,
    wins: 0,
    pnl: 0,
  }));
  for (const t of trades) {
    const h = out[new Date(t.openedAt).getHours()];
    h.trades++;
    if (t.pnl > 0) h.wins++;
    h.pnl += t.pnl;
  }
  return out;
}

/** Best and worst hours with at least `min` trades. */
export function bestWorst(stats: HourStat[], min = 3) {
  const enough = stats.filter((s) => s.trades >= min);
  if (enough.length < 2) return null;
  const sorted = [...enough].sort((a, b) => b.pnl - a.pnl);
  const best = sorted.filter((s) => s.pnl > 0).slice(0, 2);
  const worst = sorted
    .filter((s) => s.pnl < 0)
    .slice(-2)
    .reverse();
  return best.length || worst.length ? { best, worst } : null;
}

export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** "12:00–13:00": the hour a trade was opened in, as a span (23 ends at 00:00). */
export const hourRange = (h: number) => `${hourLabel(h)}–${hourLabel((h + 1) % 24)}`;

const money = (n: number) =>
  `${n < 0 ? "−" : "+"}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

/**
 * A quiet line from your record about the order you're about to place:
 * the same market and direction, and this hour of the day. Only when there
 * are enough trades to mean something (5+).
 */
export function secondOpinion(
  trades: T[],
  o: { symbol: string; side: "buy" | "sell"; now: number },
): string | null {
  const same = trades.filter((t) => t.symbol === o.symbol && t.side === o.side);
  const hour = new Date(o.now).getHours();
  const atHour = trades.filter((t) => new Date(t.openedAt).getHours() === hour);
  const lines: string[] = [];
  if (same.length >= 5) {
    const wins = same.filter((t) => t.pnl > 0).length;
    const pnl = same.reduce((a, t) => a + t.pnl, 0);
    lines.push(`your ${o.side}s here: ${wins} of ${same.length} won (${money(pnl)})`);
  }
  if (atHour.length >= 5) {
    const wins = atHour.filter((t) => t.pnl > 0).length;
    const pnl = atHour.reduce((a, t) => a + t.pnl, 0);
    lines.push(`at ${hourLabel(hour)}: ${wins} of ${atHour.length} won (${money(pnl)})`);
  }
  return lines.length ? `Your record: ${lines.join("; ")}.` : null;
}
