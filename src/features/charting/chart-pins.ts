/**
 * Pins on a chart: a note tied to one candle and one price (a mentor's words about a
 * student's entry). Kept as time and price, never pixels, so a pin stays on its spot on
 * every timeframe. The maths only; trade/components/pin-layer.tsx draws them.
 */
import type { Candle } from "./chart-api";

/** A spot on a chart: the candle's open time in ms, and a price. */
export type Spot = { at: number; price: number };

/**
 * The number of the candle a moment falls in, or null when the chart doesn't show it: older
 * than its first candle, or not revealed yet by a replay. `barMs` 0 means months, whose
 * lengths differ: the newest candle then counts as still open.
 */
export function candleOf(
  candles: readonly Pick<Candle, "time">[],
  at: number,
  barMs: number,
): number | null {
  const i = candles.findLastIndex((c) => c.time * 1000 <= at);
  if (i < 0) return null;
  const isNewest = i === candles.length - 1;
  return isNewest && barMs > 0 && at >= candles[i].time * 1000 + barMs ? null : i;
}

/** The candle's own high, low, open or close when the click was this near to it. */
export function snapToCandle(candle: Candle, price: number, near: number): number {
  const distance = (p: number) => Math.abs(p - price);
  const nearest = [candle.high, candle.low, candle.open, candle.close].reduce((a, b) =>
    distance(b) < distance(a) ? b : a,
  );
  return distance(nearest) <= near ? nearest : price;
}

/** On screen, in pixels from the chart's top left. */
export type Box = { left: number; top: number; width: number; height: number };
export type Column = { x: number; top: number; bottom: number };

/** Moving the card needs this many fewer candles under it, so it doesn't jump about while scrolling. */
const WORTH_MOVING = 3;

/**
 * Which of these places hides the fewest candles; the first of equals. `current` is where the
 * card is now, kept unless another is clearly better.
 */
export function clearestBox(boxes: readonly Box[], candles: readonly Column[], current?: number) {
  const hidden = boxes.map(
    ({ left, top, width, height }) =>
      candles.filter(
        (c) => c.x >= left && c.x <= left + width && c.bottom >= top && c.top <= top + height,
      ).length,
  );
  const best = hidden.indexOf(Math.min(...hidden));
  return current !== undefined && hidden[current] < hidden[best] + WORTH_MOVING ? current : best;
}
