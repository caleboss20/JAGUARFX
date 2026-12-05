/**
 * "You lost on this setup before." Before an order, Jaguar compares the
 * chart right now with the chart right before each of your recent losing
 * trades (same direction). When one looks very alike, you see both side by
 * side and decide: maybe it's your plan, maybe it's the feeling of wanting
 * the money back.
 *
 *   lostLookalike()   pure: the most alike losing trade, if alike enough
 *   checkLostSetup()  fetches the candles (cached) and runs it
 */
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { intervalSpec } from "@/features/market/symbols";
import { shapeScore, WINDOW, type Bar } from "./hunt";

/** Settings switch: check orders against your losing setups (on by default). */
export const LOST_SETUP_PREF = "jaguar-lost-setup-check";
/** How alike (0-100) the shapes must be to warn you. */
export const LOST_ALIKE = 80;
/** Losing trades looked at (newest first). */
const LOOK_BACK = 20;

export type LostTrade = {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  pnl: number;
  openedAt: number;
  closedAt: number;
};

export type LostMatch<T extends LostTrade = LostTrade> = {
  trade: T;
  /** The candles before that trade's entry. */
  bars: Bar[];
  score: number;
};

/** The most alike losing trade in the same direction, if at least LOST_ALIKE. */
export function lostLookalike<T extends LostTrade>(
  now: Bar[],
  side: "buy" | "sell",
  past: { trade: T; bars: Bar[] }[],
): LostMatch<T> | null {
  let best: LostMatch<T> | null = null;
  for (const p of past) {
    if (p.trade.side !== side || p.trade.pnl >= 0) continue;
    const score = shapeScore(now, p.bars);
    if (score >= LOST_ALIKE && (!best || score > best.score)) best = { ...p, score };
  }
  return best;
}

type Row = [number, string, string, string, string, string];
const toBars = (rows: Row[]): Bar[] =>
  rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));

const cache = new Map<string, Bar[]>();

/** The WINDOW candles that closed before `time` (or before now). */
async function barsBefore(symbol: string, interval: string, time?: number): Promise<Bar[]> {
  // Custom timeframes are built from a smaller one: compare on that one.
  const spec = intervalSpec(interval);
  const api = spec && !spec.months ? spec.api : "5m";
  const ms = spec && !spec.months ? spec.ms / spec.factor : 5 * 60_000;
  const key = time === undefined ? "" : `${symbol}:${interval}:${time}`;
  if (key && cache.has(key)) return cache.get(key)!;
  const end = time ?? Date.now();
  const rows = await fetchKlines<Row>(
    klinesUrl(symbol, api, {
      limit: WINDOW + 2,
      startTime: end - (WINDOW + 2) * ms,
      endTime: end,
    }),
  );
  // Only candles fully closed before the moment.
  const bars = toBars(rows)
    .filter((b) => b.t + ms <= end)
    .slice(-WINDOW);
  if (key) cache.set(key, bars);
  return bars;
}

/**
 * Looks for a losing trade whose chart looked like this one. Gives up quietly
 * (null) on any price error, so it never stops you trading.
 */
export async function checkLostSetup<T extends LostTrade>(o: {
  symbol: string;
  interval: string;
  side: "buy" | "sell";
  closed: T[];
}): Promise<(LostMatch<T> & { now: Bar[] }) | null> {
  const losers = o.closed
    .filter((t) => t.pnl < 0 && t.side === o.side)
    .sort((a, b) => b.closedAt - a.closedAt)
    .slice(0, LOOK_BACK);
  if (!losers.length) return null;
  try {
    const now = await barsBefore(o.symbol, o.interval);
    if (now.length < 10) return null;
    const past = await Promise.all(
      losers.map(async (trade) => ({
        trade,
        bars: await barsBefore(trade.symbol, o.interval, trade.openedAt).catch(() => []),
      })),
    );
    const m = lostLookalike(now, o.side, past);
    return m && { ...m, now };
  } catch {
    return null;
  }
}
