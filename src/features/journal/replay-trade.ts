/**
 * What a replay (use-trade-candles.ts and the charts on it) needs to know about
 * a trade, wherever it comes from: your own journal, or a student's class trade.
 * No screen here.
 */
import type { VelaBar } from "@/features/charting/bars";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { exitsOf } from "@/features/trade/trade-parts";

export type ReplayTrade = {
  symbol: string;
  side: "buy" | "sell";
  openedAt: number;
  /** null while it is still running: the chart then follows the market. */
  closedAt: number | null;
  entry: number;
  /** As the trade opened; a stop moved later isn't what was risked. */
  stop: number | null;
  target: number | null;
  /** Every real exit, one for each part. Empty while it runs. */
  exits: { label: string; at: number; price: number; won: boolean }[];
  /** For a made-up trade: its own candles, because the real market did something else. */
  madeUp?: { bars: VelaBar[]; interval: string };
};

/** One of your own trades, from the journal. */
export const replayOf = (t: ClosedTrade): ReplayTrade => ({
  symbol: t.symbol,
  side: t.side,
  openedAt: t.openedAt,
  closedAt: t.closedAt,
  entry: t.entry,
  stop: t.initialStopLoss ?? t.stopLoss,
  target: t.takeProfit ?? null,
  exits: exitsOf(t).map(({ label, at, price, pnl }) => ({ label, at, price, won: pnl >= 0 })),
});

/** How far a price is from the entry, compared with the stop: +2 is twice the risk. null with no stop. */
export function priceInR(t: Pick<ReplayTrade, "side" | "entry" | "stop">, price: number) {
  if (t.stop === null || t.stop === t.entry) return null;
  return ((price - t.entry) * (t.side === "buy" ? 1 : -1)) / Math.abs(t.entry - t.stop);
}

/** The candles with the newest one grown to the live price. */
export function withLivePrice(bars: VelaBar[], price: number | undefined): VelaBar[] {
  const last = bars.at(-1);
  if (!last || price === undefined || price === last.close) return bars;
  const grown = {
    ...last,
    close: price,
    high: Math.max(last.high, price),
    low: Math.min(last.low, price),
  };
  return [...bars.slice(0, -1), grown];
}
