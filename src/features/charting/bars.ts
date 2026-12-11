/**
 * Candles on their way to the chart: checked, sorted and shaped for Vela.
 *
 * Price sources are outside data, so nothing they send is trusted as it
 * arrives. A candle with a missing, negative or impossible value is dropped
 * (better a gap than a wrong candle). Pure functions, tested in charting.test.ts.
 */
import { bucketStart } from "@/features/market/symbols";

/** One candle as Vela wants it: `time` = when it opened, in milliseconds. */
export type VelaBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

/** 1 Jan 2000: no market here has older candles. */
const OLDEST = Date.UTC(2000, 0, 1);
/** A source's clock may run a little ahead of this device's. */
const CLOCK_SLACK = 24 * 3_600_000;

const num = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;

/** One row [time, open, high, low, close, volume] as a candle, or null if it can't be right. */
export function toBar(row: unknown, now = Date.now()): VelaBar | null {
  if (!Array.isArray(row)) return null;
  const [time, open, high, low, close, rawVolume] = row.slice(0, 6).map(num);
  if (!Number.isFinite(time) || time < OLDEST || time > now + CLOCK_SLACK) return null;
  if (![open, high, low, close].every((p) => Number.isFinite(p) && p > 0)) return null;
  if (high < low || high < Math.max(open, close) || low > Math.min(open, close)) return null;
  // Forex has no real volume: a missing one is 0, not a reason to lose the candle.
  const volume = Number.isFinite(rawVolume) && rawVolume >= 0 ? rawVolume : 0;
  return { time, open, high, low, close, volume };
}

/** A whole reply: bad candles dropped, oldest first, one per time (the last one sent wins). */
export function toBars(rows: unknown, now = Date.now()): { bars: VelaBar[]; dropped: number } {
  if (!Array.isArray(rows)) return { bars: [], dropped: 0 };
  const byTime = new Map<number, VelaBar>();
  let dropped = 0;
  for (const row of rows) {
    const bar = toBar(row, now);
    if (bar) byTime.set(bar.time, bar);
    else dropped++;
  }
  return { bars: [...byTime.values()].sort((a, b) => a.time - b.time), dropped };
}

/** When the candle holding time `t` opens: `ms` long, or `months` long (calendar months). */
export function periodStart(t: number, ms: number, months?: number): number {
  if (!months) return bucketStart(t, ms);
  const d = new Date(t);
  const index = d.getUTCFullYear() * 12 + d.getUTCMonth();
  const start = Math.floor(index / months) * months;
  return Date.UTC(Math.floor(start / 12), start % 12, 1);
}

/** Small candles merged into bigger ones (7m from 1m, 3M from 1M...). */
export function mergeBars(bars: VelaBar[], ms: number, months?: number): VelaBar[] {
  const out: VelaBar[] = [];
  for (const b of bars) {
    const time = periodStart(b.time, ms, months);
    const last = out.at(-1);
    if (last?.time === time) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else out.push({ ...b, time });
  }
  return out;
}

/** A new price moves the newest candle, or opens the next one when its time is up. */
export function applyPrice(bar: VelaBar, price: number, at: number, ms: number): VelaBar {
  if (!Number.isFinite(price) || price <= 0 || at < bar.time) return bar;
  const start = ms ? bucketStart(at, ms) : bar.time;
  if (start > bar.time)
    return { time: start, open: price, high: price, low: price, close: price, volume: 0 };
  return {
    ...bar,
    high: Math.max(bar.high, price),
    low: Math.min(bar.low, price),
    close: price,
  };
}
