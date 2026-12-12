/**
 * Chart studies: the maths behind chart types (Heikin Ashi) and indicators
 * (moving averages, Bollinger Bands, RSI, MACD). Pure functions, no I/O: they
 * take candles and return one value per candle (null while there isn't enough
 * history yet), so they're easy to test against known numbers.
 *
 * Formulas follow the standard definitions TradingView uses:
 *   SMA   average of the last n closes
 *   EMA   k = 2 / (n + 1), seeded with the SMA of the first n closes
 *   BB    SMA(n) ± mult × population standard deviation of the last n closes
 *   RSI   Wilder's smoothing (an EMA with k = 1 / n) of gains and losses
 *   MACD  EMA(fast) − EMA(slow); signal = EMA(signal) of MACD; histogram = MACD − signal
 */

export type Ohlc = { open: number; high: number; low: number; close: number };
export type Series = (number | null)[];

/** Heikin Ashi ("average bar") candles: smoother, so trends are easier to see. */
export function heikinAshi<T extends Ohlc>(bars: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const close = (b.open + b.high + b.low + b.close) / 4;
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      ...b,
      open,
      close,
      high: Math.max(b.high, open, close),
      low: Math.min(b.low, open, close),
    });
  }
  return out;
}

export function sma(values: number[], n: number): Series {
  const out: Series = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}

/** EMA over a series that may start with nulls (used for MACD's signal line). */
export function ema(values: Series, n: number): Series {
  const out: Series = [];
  const k = 2 / (n + 1);
  let prev: number | null = null;
  let seed: number[] = [];
  for (const v of values) {
    if (v === null) {
      out.push(null);
      continue;
    }
    if (prev === null) {
      seed.push(v);
      if (seed.length === n) {
        prev = seed.reduce((a, b) => a + b, 0) / n;
        seed = [];
        out.push(prev);
      } else out.push(null);
      continue;
    }
    prev = v * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

export function bollinger(values: number[], n: number, mult: number) {
  const mid = sma(values, n);
  const upper: Series = [];
  const lower: Series = [];
  for (let i = 0; i < values.length; i++) {
    const m = mid[i];
    if (m === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let sq = 0;
    for (let j = i - n + 1; j <= i; j++) sq += (values[j] - m) ** 2;
    const sd = Math.sqrt(sq / n);
    upper.push(m + mult * sd);
    lower.push(m - mult * sd);
  }
  return { mid, upper, lower };
}

export function rsi(values: number[], n: number): Series {
  const out: Series = values.map(() => null);
  if (values.length <= n) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  const value = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[n] = value();
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = value();
  }
  return out;
}

export function macd(values: number[], fast: number, slow: number, signal: number) {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) => {
    const a = f[i];
    const b = s[i];
    return a === null || b === null ? null : a - b;
  });
  const sig = ema(line, signal);
  const hist: Series = line.map((m, i) => {
    const g = sig[i];
    return m === null || g === null ? null : m - g;
  });
  return { line, signal: sig, hist };
}

/** Simple average over a series that may start with nulls (Stochastic's smoothing). */
export function smaSeries(values: Series, n: number): Series {
  return values.map((_, i) => {
    if (i < n - 1) return null;
    const win = values.slice(i - n + 1, i + 1);
    return win.some((v) => v === null) ? null : (win as number[]).reduce((a, b) => a + b, 0) / n;
  });
}

/**
 * Average True Range (Wilder): how far price typically moves in one candle,
 * gaps included. The first value is the plain average of n true ranges.
 */
export function atr(bars: Ohlc[], n: number): Series {
  const out: Series = bars.map(() => null);
  const tr = bars.map((b, i) =>
    i === 0
      ? b.high - b.low
      : Math.max(
          b.high - b.low,
          Math.abs(b.high - bars[i - 1].close),
          Math.abs(b.low - bars[i - 1].close),
        ),
  );
  if (bars.length < n) return out;
  let prev = tr.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = prev;
  for (let i = n; i < bars.length; i++) {
    prev = (prev * (n - 1) + tr[i]) / n;
    out[i] = prev;
  }
  return out;
}

/**
 * Stochastic oscillator: where the close sits in the last `k` candles' range
 * (0 = at the low, 100 = at the high), smoothed into %K, with %D its average.
 */
export function stochastic(bars: Ohlc[], k: number, smooth: number, d: number) {
  const raw: Series = bars.map((b, i) => {
    if (i < k - 1) return null;
    const win = bars.slice(i - k + 1, i + 1);
    const hi = Math.max(...win.map((x) => x.high));
    const lo = Math.min(...win.map((x) => x.low));
    return hi === lo ? 50 : ((b.close - lo) / (hi - lo)) * 100;
  });
  const kLine = smaSeries(raw, smooth);
  return { k: kLine, d: smaSeries(kLine, d) };
}

/** Weighted moving average: the newest close counts n times, the oldest once. */
export function wma(values: number[], n: number): Series {
  const div = (n * (n + 1)) / 2;
  return values.map((_, i) => {
    if (i < n - 1) return null;
    let sum = 0;
    for (let j = 0; j < n; j++) sum += values[i - j] * (n - j);
    return sum / div;
  });
}

export type TimedBar = Ohlc & { time: number; volume?: number };

/**
 * VWAP, restarting every day (UTC), like TradingView's "Session" anchor:
 * the average price paid today, weighted by how much traded at each price.
 * With no volume (some forex feeds) every candle counts the same.
 */
export function vwap(bars: TimedBar[]): Series {
  let day = -1;
  let pv = 0;
  let vol = 0;
  return bars.map((b) => {
    const d = Math.floor(b.time / 86400);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    const w = b.volume && b.volume > 0 ? b.volume : 1;
    pv += ((b.high + b.low + b.close) / 3) * w;
    vol += w;
    return pv / vol;
  });
}

/** Highest high and lowest low of the last n candles (and the middle). */
export function donchian(bars: Ohlc[], n: number) {
  const upper: Series = [];
  const lower: Series = [];
  const mid: Series = [];
  for (let i = 0; i < bars.length; i++) {
    if (i < n - 1) {
      upper.push(null);
      lower.push(null);
      mid.push(null);
      continue;
    }
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      hi = Math.max(hi, bars[j].high);
      lo = Math.min(lo, bars[j].low);
    }
    upper.push(hi);
    lower.push(lo);
    mid.push((hi + lo) / 2);
  }
  return { upper, mid, lower };
}

/** Keltner Channels: an EMA with bands a multiple of ATR away. */
export function keltner(bars: Ohlc[], n: number, mult: number, atrLen: number) {
  const mid = ema(
    bars.map((b) => b.close),
    n,
  );
  const a = atr(bars, atrLen);
  const off = (sign: 1 | -1): Series =>
    mid.map((m, i) => (m === null || a[i] === null ? null : m + sign * mult * a[i]!));
  return { upper: off(1), mid, lower: off(-1) };
}

/**
 * Supertrend: a line under the price in an uptrend and above it in a
 * downtrend, flipping when a close breaks through it. `up` says which.
 */
export function supertrend(bars: Ohlc[], n: number, mult: number) {
  const a = atr(bars, n);
  const line: Series = bars.map(() => null);
  const up: (boolean | null)[] = bars.map(() => null);
  let finalUpper = 0;
  let finalLower = 0;
  let trendUp = true;
  let started = false;
  for (let i = 0; i < bars.length; i++) {
    const v = a[i];
    if (v === null) continue;
    const b = bars[i];
    const hl2 = (b.high + b.low) / 2;
    const basicUpper = hl2 + mult * v;
    const basicLower = hl2 - mult * v;
    const prevClose = i > 0 ? bars[i - 1].close : b.close;
    if (!started) {
      finalUpper = basicUpper;
      finalLower = basicLower;
      trendUp = b.close >= hl2;
      started = true;
    } else {
      finalUpper = basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
      finalLower = basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;
      if (trendUp && b.close < finalLower) trendUp = false;
      else if (!trendUp && b.close > finalUpper) trendUp = true;
    }
    line[i] = trendUp ? finalLower : finalUpper;
    up[i] = trendUp;
  }
  return { line, up };
}

/** Ichimoku Cloud's five lines (the two spans are shifted forward by `shift`). */
export function ichimoku(bars: Ohlc[], conv: number, base: number, spanB: number, shift: number) {
  const mid = (n: number) => donchian(bars, n).mid;
  const tenkan = mid(conv);
  const kijun = mid(base);
  const a: Series = tenkan.map((t, i) =>
    t === null || kijun[i] === null ? null : (t + kijun[i]!) / 2,
  );
  const b = mid(spanB);
  const ahead = (s: Series): Series => [...Array(shift).fill(null), ...s].slice(0, s.length);
  const behind = (s: Series): Series => [...s.slice(shift), ...Array(shift).fill(null)];
  return {
    tenkan,
    kijun,
    spanA: ahead(a),
    spanB: ahead(b),
    lagging: behind(bars.map((x) => x.close)),
  };
}

/** Parabolic SAR: dots that trail the price and flip sides when it reverses. */
export function psar(bars: Ohlc[], step: number, max: number): Series {
  const out: Series = bars.map(() => null);
  if (bars.length < 2) return out;
  let up = bars[1].close >= bars[0].close;
  let sar = up ? bars[0].low : bars[0].high;
  let ep = up ? bars[0].high : bars[0].low;
  let af = step;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i];
    sar = sar + af * (ep - sar);
    // Never inside the last two candles.
    if (up) sar = Math.min(sar, bars[i - 1].low, bars[Math.max(0, i - 2)].low);
    else sar = Math.max(sar, bars[i - 1].high, bars[Math.max(0, i - 2)].high);
    if (up ? b.low < sar : b.high > sar) {
      up = !up;
      sar = ep;
      ep = up ? b.high : b.low;
      af = step;
    } else if (up ? b.high > ep : b.low < ep) {
      ep = up ? b.high : b.low;
      af = Math.min(max, af + step);
    }
    out[i] = sar;
  }
  return out;
}

/** CCI: how far the typical price is from its average, in "mean deviations". */
export function cci(bars: Ohlc[], n: number): Series {
  const tp = bars.map((b) => (b.high + b.low + b.close) / 3);
  const avg = sma(tp, n);
  return tp.map((v, i) => {
    const m = avg[i];
    if (m === null) return null;
    let dev = 0;
    for (let j = i - n + 1; j <= i; j++) dev += Math.abs(tp[j] - m);
    dev /= n;
    return dev === 0 ? 0 : (v - m) / (0.015 * dev);
  });
}

/** ADX with +DI and −DI (Wilder): trend STRENGTH, not direction. */
export function adx(bars: Ohlc[], n: number) {
  const len = bars.length;
  const plus: Series = Array(len).fill(null);
  const minus: Series = Array(len).fill(null);
  const adxOut: Series = Array(len).fill(null);
  if (len <= n * 2) return { adx: adxOut, plus, minus };
  let tr = 0;
  let pdm = 0;
  let mdm = 0;
  const dx: number[] = [];
  for (let i = 1; i < len; i++) {
    const b = bars[i];
    const p = bars[i - 1];
    const upMove = b.high - p.high;
    const downMove = p.low - b.low;
    const t = Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close));
    const pd = upMove > downMove && upMove > 0 ? upMove : 0;
    const md = downMove > upMove && downMove > 0 ? downMove : 0;
    if (i <= n) {
      tr += t;
      pdm += pd;
      mdm += md;
      if (i < n) continue;
    } else {
      tr = tr - tr / n + t;
      pdm = pdm - pdm / n + pd;
      mdm = mdm - mdm / n + md;
    }
    const pdi = tr === 0 ? 0 : (100 * pdm) / tr;
    const mdi = tr === 0 ? 0 : (100 * mdm) / tr;
    plus[i] = pdi;
    minus[i] = mdi;
    dx.push(pdi + mdi === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / (pdi + mdi));
    if (dx.length === n) adxOut[i] = dx.reduce((x, y) => x + y, 0) / n;
    else if (dx.length > n) adxOut[i] = (adxOut[i - 1]! * (n - 1) + dx[dx.length - 1]) / n;
  }
  return { adx: adxOut, plus, minus };
}

/** Williams %R: like Stochastic, but from 0 (top of the range) to −100 (bottom). */
export function williamsR(bars: Ohlc[], n: number): Series {
  const { upper, lower } = donchian(bars, n);
  return bars.map((b, i) => {
    const hi = upper[i];
    const lo = lower[i];
    if (hi === null || lo === null) return null;
    return hi === lo ? -50 : ((hi - b.close) / (hi - lo)) * -100;
  });
}

/** On-balance volume: adds the volume on up candles, subtracts it on down candles. */
export function obv(bars: TimedBar[]): Series {
  let total = 0;
  return bars.map((b, i) => {
    if (i > 0) {
      const v = b.volume ?? 0;
      if (b.close > bars[i - 1].close) total += v;
      else if (b.close < bars[i - 1].close) total -= v;
    }
    return total;
  });
}

/** Rate of change: how much the price moved over the last n candles, in %. */
export function roc(values: number[], n: number): Series {
  return values.map((v, i) =>
    i < n || values[i - n] === 0 ? null : ((v - values[i - n]) / values[i - n]) * 100,
  );
}

/**
 * Classic pivot points from the PREVIOUS period's high, low and close:
 * daily pivots on intraday charts, weekly on daily, monthly on weekly.
 * Returns stepped lines (constant within each period).
 */
export function pivots(bars: TimedBar[], period: "day" | "week" | "month") {
  const key = (t: number) => {
    const d = new Date(t * 1000);
    if (period === "day") return Math.floor(t / 86400);
    if (period === "month") return d.getUTCFullYear() * 12 + d.getUTCMonth();
    return Math.floor((t / 86400 + 3) / 7); // weeks start on Monday
  };
  const names = ["p", "r1", "r2", "r3", "s1", "s2", "s3"] as const;
  const out = Object.fromEntries(
    names.map((n) => [n, bars.map(() => null as number | null)]),
  ) as Record<(typeof names)[number], Series>;
  let cur = -1;
  let hi = 0;
  let lo = 0;
  let close = 0;
  let levels: Record<(typeof names)[number], number> | null = null;
  bars.forEach((b, i) => {
    const k = key(b.time);
    if (k !== cur) {
      if (cur !== -1) {
        const p = (hi + lo + close) / 3;
        levels = {
          p,
          r1: 2 * p - lo,
          s1: 2 * p - hi,
          r2: p + (hi - lo),
          s2: p - (hi - lo),
          r3: hi + 2 * (p - lo),
          s3: lo - 2 * (hi - p),
        };
      }
      cur = k;
      hi = b.high;
      lo = b.low;
    } else {
      hi = Math.max(hi, b.high);
      lo = Math.min(lo, b.low);
    }
    close = b.close;
    if (levels) for (const n of names) out[n][i] = levels[n];
  });
  return out;
}

// ---------------------------------------------------------------------------
// Chart types (the indicator list and settings live in indicators.ts)
// ---------------------------------------------------------------------------

export type ChartType = "candles" | "hollow" | "heikin" | "bars" | "line" | "area" | "whiteboard";

/** The chart type to go back to when you leave the whiteboard (Alt+B or its button). */
export const BOARD_RETURN_PREF = "jaguar-chart-type-before-board";

/**
 * Alt+B and the board button: onto the whiteboard (remembering where you came
 * from), or back to that type. An unknown saved type goes back to candles.
 */
export function toggleBoard(current: string, before: string): { type: ChartType; before: string } {
  if (current !== "whiteboard") return { type: "whiteboard", before: current };
  const back = CHART_TYPES.some((t) => t.id === before && t.id !== "whiteboard")
    ? (before as ChartType)
    : "candles";
  return { type: back, before };
}

export const CHART_TYPES: { id: ChartType; label: string; hint: string }[] = [
  { id: "candles", label: "Candles", hint: "Open, high, low and close for each period." },
  {
    id: "hollow",
    label: "Hollow candles",
    hint: "Empty when the price closed higher than it opened, filled when lower.",
  },
  {
    id: "heikin",
    label: "Heikin Ashi",
    hint: "Averaged candles: smoother, so trends stand out. Not the real prices of each period.",
  },
  { id: "bars", label: "Bars", hint: "Like candles, drawn as thin bars (OHLC)." },
  { id: "line", label: "Line", hint: "Just the closing prices joined up. The calmest view." },
  { id: "area", label: "Area", hint: "A line with the space under it shaded." },
  {
    id: "whiteboard",
    label: "Whiteboard (no candles)",
    hint: "Hides the price, keeping the price scale and times: a blank board to draw your entry model on. Switch back any time.",
  },
];
