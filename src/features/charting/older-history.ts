/** Scrolling back to the first candle loads older ones (Vela doesn't by itself). */
import type { Vela } from "@luxalgo/vela";

/** Candles loaded first, and how many more each time, up to MOST. */
export const HISTORY = 500;
const MORE = 1000;
const MOST = 10_000;

/** Candles to load first: the usual HISTORY, or more when asked (up to MOST). */
export function historyFor(wanted?: number): number {
  return Math.min(MOST, Math.max(HISTORY, Math.ceil(wanted ?? 0)));
}

export function loadOlderOnScroll(chart: Vela): () => void {
  let oldest: number | null = null;
  let atStart = false; // nothing older exists
  let busy = false; // one load at a time, until it has really finished
  const check = () => {
    const view = chart.getVisibleRange();
    const bars = chart.market.bars ?? HISTORY;
    if (!view || busy || atStart || oldest === null || bars >= MOST) return;
    if (chart.replay.state.active) return; // a replay keeps the candles it started with
    // Half a screen early, so you rarely see the end.
    if (view.from > oldest + (view.to - view.from) / 2) return;
    busy = true;
    void chart.setMarket({ bars: Math.min(bars + MORE, MOST) });
  };
  const offs = [
    chart.on("load:start", () => {
      oldest = null;
      atStart = false;
      busy = false;
    }),
    chart.on("history:complete", ({ reason, oldestTime }) => {
      busy = false;
      // The same first candle after asking for more: that was all of it.
      // (A failed load may be tried again on the next scroll.)
      if (reason !== "aborted")
        atStart = reason === "genesis" || (oldest !== null && oldestTime === oldest);
      oldest = oldestTime;
    }),
    chart.on("viewport:changed", check),
  ];
  return () => offs.forEach((off) => off());
}
