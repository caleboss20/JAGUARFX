/**
 * What a real broker charges, in a backtest: the spread and (when you
 * practise a firm's challenge) the firm's commission. Optional per backtest
 * ("Include trading costs"), on by default for new ones; older backtests keep
 * their cost-free results.
 *
 *   Spread      the same normalSpread as the paper account, widened around
 *               big news and at the 5pm New York rollover by the same
 *               spreadWidening (trade/news-spread.ts). The news comes from
 *               past-events.ts (Fed decisions and US jobs reports), because the
 *               live calendar feed only covers this week.
 *   Prices      candles are mid prices. A buy enters at the ask and exits at
 *               the bid, a sell the other way round, so a buy's stop is hit
 *               when the BID touches it (low - half the spread).
 *   Commission  the firm's own (commissionRound in challenge/rules.ts), worked
 *               out when the trade opens and charged when it closes. Jaguar
 *               itself charges none, so a backtest without a firm has none.
 *
 * Pure and tested (backtest-costs.test.ts).
 */
import { marketInfo } from "@/features/market/symbols";
import { commissionRound, type ChallengePreset } from "@/features/challenge/rules";
import { normalSpread } from "@/features/trade/paper-account";
import { spreadWidening, type SpreadEvent, type Widening } from "@/features/trade/news-spread";
import { pastEvents } from "./past-events";
import type { Bar, Side } from "./backtest-engine";

/** How far either side of a candle time to look for news (the window is minutes wide). */
const NEWS_LOOK_MS = 3_600_000;

/** Past US news around a moment, as the spread rule reads it (they move USD markets). */
export function pastSpreadEvents(atMs: number): SpreadEvent[] {
  return pastEvents(atMs - NEWS_LOOK_MS, atMs + NEWS_LOOK_MS).map((e) => ({
    at: e.at,
    currency: "USD",
    impact: "high",
    title: e.title,
  }));
}

/** The spread (ask minus bid, in price) at a candle: normal, or wider at news and rollover. */
export function backtestSpread(
  symbol: string,
  mid: number,
  atSec: number,
): { spread: number; widening: Widening } {
  const at = atSec * 1000;
  const widening = spreadWidening(symbol, at, pastSpreadEvents(at));
  return { spread: normalSpread(mid, symbol) * widening.factor, widening };
}

const dir = (s: Side) => (s === "buy" ? 1 : -1);

/** The price you deal at: a buy pays the ask (mid + half), a sell gets the bid. */
export const entryPrice = (side: Side, mid: number, half: number) => mid + dir(side) * half;

/** The price you close at: a buy sells at the bid, a sell buys back at the ask. */
export const closePrice = (side: Side, mid: number, half: number) => mid - dir(side) * half;

/** A candle moved by `by` (bid candle: -half, ask candle: +half). */
export const shiftBar = (bar: Bar, by: number): Bar =>
  by === 0
    ? bar
    : {
        ...bar,
        open: bar.open + by,
        high: bar.high + by,
        low: bar.low + by,
        close: bar.close + by,
      };

/** Round-trip commission for a trade at the firm's rates; 0 without a firm. */
export function commissionFor(
  preset: ChallengePreset | undefined,
  symbol: string,
  size: number,
  price: number,
): number {
  return commissionRound(preset, symbol, size, price, marketInfo(symbol)?.lotUnits ?? 1);
}

/** "1.0 pip" for forex, "$12.40" for crypto: the spread in the words traders use. */
export function spreadWords(symbol: string, spread: number): string {
  const m = marketInfo(symbol);
  if (m?.kind === "forex" && m.pip) {
    const pips = spread / m.pip;
    return `${pips.toFixed(1)} pip${pips === 1 ? "" : "s"}`;
  }
  return `${spread.toPrecision(3)} in price`;
}
