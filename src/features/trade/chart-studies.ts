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

// ---------------------------------------------------------------------------
// Settings: which chart type and indicators are on (saved per browser)
// ---------------------------------------------------------------------------

export type ChartType = "candles" | "hollow" | "heikin" | "bars" | "line" | "area";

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
];

export type IndicatorId = "sma" | "ema" | "bb" | "rsi" | "macd" | "atr" | "stoch";

export type IndicatorSettings = {
  sma: { on: boolean; period: number };
  ema: { on: boolean; period: number };
  bb: { on: boolean; period: number; mult: number };
  rsi: { on: boolean; period: number };
  macd: { on: boolean; fast: number; slow: number; signal: number };
  atr: { on: boolean; period: number };
  stoch: { on: boolean; k: number; smooth: number; d: number };
};

export const DEFAULT_INDICATORS: IndicatorSettings = {
  sma: { on: false, period: 20 },
  ema: { on: false, period: 50 },
  bb: { on: false, period: 20, mult: 2 },
  rsi: { on: false, period: 14 },
  macd: { on: false, fast: 12, slow: 26, signal: 9 },
  atr: { on: false, period: 14 },
  stoch: { on: false, k: 14, smooth: 3, d: 3 },
};

/** Saved settings, filled in with defaults for anything missing or broken. */
export function readIndicators(raw: string): IndicatorSettings {
  let saved: Partial<Record<IndicatorId, Record<string, unknown>>> = {};
  try {
    saved = raw ? JSON.parse(raw) : {};
  } catch {
    saved = {};
  }
  const out = structuredClone(DEFAULT_INDICATORS);
  for (const id of Object.keys(out) as IndicatorId[]) {
    const s = saved?.[id];
    if (!s || typeof s !== "object") continue;
    const target = out[id] as Record<string, number | boolean>;
    for (const key of Object.keys(target)) {
      const v = s[key];
      if (key === "on" && typeof v === "boolean") target.on = v;
      else if (key !== "on" && typeof v === "number" && Number.isFinite(v))
        target[key] = clampSetting(key, v);
    }
  }
  return out;
}

/** Keep numbers sensible: periods 1-500, Bollinger width 0.5-5. */
export function clampSetting(key: string, v: number): number {
  if (key === "mult") return Math.min(5, Math.max(0.5, Math.round(v * 10) / 10));
  return Math.min(500, Math.max(1, Math.round(v)));
}

export const INDICATOR_INFO: Record<
  IndicatorId,
  { name: string; short: string; what: string; how: string; pane: "price" | "own" }
> = {
  sma: {
    name: "Moving average (MA)",
    short: "The average price of the last few candles, drawn as a line.",
    what: "Adds up the closing prices of the last 20 candles (or however many you choose) and divides by 20. As each new candle closes, the oldest drops off, so the line 'moves' with the price.",
    how: "Price above a rising MA suggests an uptrend; below a falling MA, a downtrend. Many traders only buy above the MA and only sell below it.",
    pane: "price",
  },
  ema: {
    name: "Exponential moving average (EMA)",
    short: "A moving average that reacts faster to the latest prices.",
    what: "Like the MA, but recent candles count more than older ones, so it turns sooner when the price changes direction. The 50 EMA and 200 EMA are watched by many traders.",
    how: "Use it like an MA: a quick way to see the trend. A fast EMA crossing above a slow one is a common sign a new uptrend may be starting.",
    pane: "price",
  },
  bb: {
    name: "Bollinger Bands",
    short: "A band around the price that widens when markets get jumpy.",
    what: "A 20-candle moving average with a line above and below it, two 'standard deviations' away. About 95% of closes land inside the band.",
    how: "A narrow band means a quiet market (often before a big move). Touching the top band isn't a sell signal by itself: in strong trends price can ride the band.",
    pane: "price",
  },
  rsi: {
    name: "Relative Strength Index (RSI)",
    short: "A 0-100 gauge of how strongly price has been rising or falling.",
    what: "Compares the size of recent up-moves with recent down-moves over the last 14 candles. Above 70 is called 'overbought', below 30 'oversold'.",
    how: "Overbought doesn't mean 'sell now': strong trends stay overbought for a long time. It's most useful for spotting moves that are running out of steam.",
    pane: "own",
  },
  macd: {
    name: "MACD",
    short: "Shows when momentum is building or fading.",
    what: "The gap between a fast (12) and slow (26) EMA, plus a 'signal' line (a 9 EMA of that gap). The bars show the difference between the two lines.",
    how: "Bars growing above zero: upward momentum is building. MACD crossing above its signal line is a common buy signal; below, a sell signal. It lags price, so it confirms rather than predicts.",
    pane: "own",
  },
  atr: {
    name: "Average True Range (ATR)",
    short: "How far price usually moves in one candle.",
    what: "The average size of the last 14 candles, counting any gap from the previous close. It says nothing about direction, only how lively the market is.",
    how: "Use it to place your stop: a stop closer than about 1 ATR is often hit by normal wiggles. A rising ATR means bigger moves, so a smaller size keeps your risk the same.",
    pane: "own",
  },
  stoch: {
    name: "Stochastic",
    short: "Where the price closed within its recent range, 0 to 100.",
    what: "100 means the close was at the highest price of the last 14 candles, 0 at the lowest. %K is that reading smoothed; %D is the average of %K. Above 80 is 'overbought', below 20 'oversold'.",
    how: "Like RSI, it works best in sideways markets: %K crossing above %D below 20 can mark a turn up. In strong trends it stays high (or low) for a long time, so don't fight the trend with it.",
    pane: "own",
  },
};
