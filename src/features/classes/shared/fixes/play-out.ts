/**
 * What a corrected trade would have done on the candles that really came: filled when the price
 * first reaches its entry, then its stop or its target, whichever comes first.
 *
 * Honest rather than kind. When one candle touches both, or fills the entry and touches the stop,
 * nobody can know the order, so the stop counts. A target in the candle that filled it doesn't.
 * No costs and no spread: it compares two ideas, it isn't an account.
 */
import type { VelaBar } from "@/features/charting/bars";
import type { Levels } from "./fix";

export type Outcome = {
  state: "never" | "stop" | "target" | "open";
  /** In R, the risk of this version; null when it never filled or has no stop. */
  r: number | null;
};

export function playOut(
  bars: readonly VelaBar[],
  { side, entry, stop, target }: Levels,
  from: number,
): Outcome | null {
  // The candle the trade began in counts: the entry may have been there at once.
  const start = bars.findLastIndex((b) => b.time <= from);
  if (start < 0) return null;
  const way = side === "buy" ? 1 : -1;
  const inR = (price: number) =>
    stop === null || stop === entry ? null : ((price - entry) * way) / Math.abs(entry - stop);
  let isIn = false;
  for (const bar of bars.slice(start)) {
    const wasIn = isIn;
    isIn ||= bar.low <= entry && bar.high >= entry;
    if (!isIn) continue;
    if (stop !== null && (side === "buy" ? bar.low <= stop : bar.high >= stop))
      return { state: "stop", r: inR(stop) };
    if (wasIn && target !== null && (side === "buy" ? bar.high >= target : bar.low <= target))
      return { state: "target", r: inR(target) };
  }
  return isIn
    ? { state: "open", r: inR(bars[bars.length - 1].close) }
    : { state: "never", r: null };
}

export const OUTCOME_TEXT: Record<Outcome["state"], string> = {
  never: "The price never came to this entry",
  stop: "Stopped out",
  target: "Reached its target",
  open: "Still open at the last candle",
};
