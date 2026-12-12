/**
 * "You lost on this setup before." Before an order, Jaguar compares the
 * chart right now with the chart right before each of your recent trades on
 * this market in the same direction, winners and losers. You see both
 * charts side by side and decide: maybe it's your plan, maybe it's the
 * feeling of wanting the money back.
 *
 * It only speaks when the evidence says so (the founder, 12 Dec 2026: the
 * old check warned on one lookalike loss and contradicted Hunt, which was
 * right):
 *   - one lookalike loss is chance, not a pattern: it needs MIN_LOSSES_TO_WARN
 *   - lookalike wins count too: it warns only when the losses outnumber them
 *   - an order Hunt suggested is judged by Hunt's own record of that setup
 *     (orderCheck), so the two never disagree on the same trade
 *
 *   alikeRecord()     pure: lookalike wins, losses, and the closest loss
 *   orderCheck()      pure: which evidence judges this order, and its verdict
 *   checkLostSetup()  fetches the candles (cached) and runs it
 */
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { intervalSpec } from "@/features/market/symbols";
import { setupRecord, shapeScore, WINDOW, type Bar, type HuntMatch, type HuntSetup } from "./hunt";

/** Settings switch: check orders against your losing setups (on by default). */
export const LOST_SETUP_PREF = "jaguar-lost-setup-check";
/** How alike (0-100) the shapes must be to warn you. */
export const LOST_ALIKE = 80;
/** Your trades looked at (newest first). */
const LOOK_BACK = 30;
/**
 * Losses on lookalike charts needed before warning. One is chance: even a
 * good setup loses sometimes (the same honesty as the rule of 100).
 */
export const MIN_LOSSES_TO_WARN = 2;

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

/** Lookalike trades: how they ended, and the closest loss (shown side by side). */
export type AlikeRecord<T extends LostTrade = LostTrade> = {
  wins: number;
  losses: number;
  closestLoss: LostMatch<T> | null;
};

/** Every past trade in the same direction whose chart looked at least LOST_ALIKE like now. */
export function alikeRecord<T extends LostTrade>(
  now: Bar[],
  side: "buy" | "sell",
  past: { trade: T; bars: Bar[] }[],
): AlikeRecord<T> {
  const rec: AlikeRecord<T> = { wins: 0, losses: 0, closestLoss: null };
  for (const p of past) {
    if (p.trade.side !== side || p.trade.pnl === 0 || p.bars.length < 10) continue;
    const score = shapeScore(now, p.bars);
    if (score < LOST_ALIKE) continue;
    if (p.trade.pnl > 0) rec.wins++;
    else {
      rec.losses++;
      if (!rec.closestLoss || score > rec.closestLoss.score) rec.closestLoss = { ...p, score };
    }
  }
  return rec;
}

/** Enough losses, and more than wins: the record really says "careful". */
export function losingRecord(rec: { wins: number; losses: number }): boolean {
  return rec.losses >= MIN_LOSSES_TO_WARN && rec.losses > rec.wins;
}

/**
 * Which evidence judges this order. The trade Hunt suggested (same market,
 * same direction, a setup you didn't mark to avoid) is judged by that
 * setup's own record of shadow trades, the same numbers Hunt's alert showed;
 * anything else by your lookalike trades.
 */
export function orderCheck(o: {
  symbol: string;
  side: "buy" | "sell";
  huntMatch?: HuntMatch;
  huntSetup?: HuntSetup;
  /** All of Hunt's matches (for the setup's record). */
  matches: HuntMatch[];
}):
  | { by: "hunt"; warn: boolean; wins: number; losses: number; setupName: string }
  | { by: "lookalike" } {
  const { huntMatch: m, huntSetup: s } = o;
  const fromHunt =
    !!m &&
    !!s &&
    !s.avoid &&
    m.setupId === s.id &&
    m.symbol === o.symbol &&
    (s.direction === "long" ? "buy" : "sell") === o.side;
  if (!fromHunt) return { by: "lookalike" };
  const rec = setupRecord(o.matches.filter((x) => x.setupId === s.id && x.id !== m.id));
  return {
    by: "hunt",
    warn: losingRecord(rec),
    wins: rec.wins,
    losses: rec.losses,
    setupName: s.name,
  };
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
 * Did charts like this one, on this market, mostly lose for you? Returns the
 * closest loss and the lookalike record only when they did (losingRecord).
 * Gives up quietly (null) on any price error, so it never stops you trading.
 */
export async function checkLostSetup<T extends LostTrade>(o: {
  symbol: string;
  interval: string;
  side: "buy" | "sell";
  closed: T[];
}): Promise<(LostMatch<T> & { now: Bar[]; wins: number; losses: number }) | null> {
  // This market only: another market's chart isn't this setup.
  const mine = o.closed
    .filter((t) => t.symbol === o.symbol && t.side === o.side && t.pnl !== 0)
    .sort((a, b) => b.closedAt - a.closedAt)
    .slice(0, LOOK_BACK);
  if (mine.filter((t) => t.pnl < 0).length < MIN_LOSSES_TO_WARN) return null;
  try {
    const now = await barsBefore(o.symbol, o.interval);
    if (now.length < 10) return null;
    const past = await Promise.all(
      mine.map(async (trade) => ({
        trade,
        bars: await barsBefore(trade.symbol, o.interval, trade.openedAt).catch(() => []),
      })),
    );
    const rec = alikeRecord(now, o.side, past);
    if (!losingRecord(rec) || !rec.closestLoss) return null;
    return { ...rec.closestLoss, now, wins: rec.wins, losses: rec.losses };
  } catch {
    return null;
  }
}
