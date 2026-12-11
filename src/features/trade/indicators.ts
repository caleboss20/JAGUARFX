/**
 * The indicator library: every indicator Jaguar can draw, its settings and a
 * plain-English explanation, plus the list of indicators on your chart.
 *
 * Free and unlimited (TradingView's free plan allows 2 at once): add as many
 * as you like, the same one several times with different settings (EMA 9,
 * EMA 21, EMA 200...), each in its own colour. Save a set as a template.
 *
 * Saved in localStorage as a list:
 *   [{ id, type: "ema", params: { period: 50 }, color: "#ff6d00", hidden? }]
 * The old format ({ sma: { on, period }, ... }) is read and converted.
 */

import { readVelaStudies, type VelaStudy } from "@/features/charting/vela-indicators";

export type IndicatorType =
  | "sma"
  | "ema"
  | "wma"
  | "vwap"
  | "bb"
  | "keltner"
  | "donchian"
  | "supertrend"
  | "psar"
  | "ichimoku"
  | "pivots"
  | "rsi"
  | "macd"
  | "stoch"
  | "cci"
  | "williams"
  | "roc"
  | "adx"
  | "atr"
  | "obv";

export type IndicatorGroup =
  "Trend" | "Bands and channels" | "Momentum" | "Volatility" | "Volume" | "Levels";

export type Param = {
  key: string;
  label: string;
  def: number;
  min: number;
  max: number;
  step: number;
  /** One line on what changing it does. */
  hint?: string;
};

export type IndicatorDef = {
  name: string;
  group: IndicatorGroup;
  /** One line under the name in the list. */
  short: string;
  what: string;
  how: string;
  pane: "price" | "own";
  params: Param[];
  color: string;
  /** The tag on the chart, e.g. "EMA 50". */
  label: (p: Record<string, number>) => string;
};

const period = (def: number, hint = "How many candles it looks back over."): Param => ({
  key: "period",
  label: "Candles",
  def,
  min: 1,
  max: 500,
  step: 1,
  hint,
});
const mult = (def: number, label = "Width"): Param => ({
  key: "mult",
  label,
  def,
  min: 0.1,
  max: 10,
  step: 0.1,
});

export const INDICATORS: Record<IndicatorType, IndicatorDef> = {
  // ---- Trend ----
  sma: {
    name: "Moving average (MA)",
    group: "Trend",
    short: "The average price of the last few candles, drawn as a line.",
    what: "Adds up the closing prices of the last 20 candles (or however many you choose) and divides by 20. As each new candle closes, the oldest drops off, so the line 'moves' with the price.",
    how: "Price above a rising MA suggests an uptrend; below a falling MA, a downtrend. Many traders only buy above the MA and only sell below it.",
    pane: "price",
    params: [period(20)],
    color: "#2962ff",
    label: (p) => `MA ${p.period}`,
  },
  ema: {
    name: "Exponential moving average (EMA)",
    group: "Trend",
    short: "A moving average that reacts faster to the latest prices.",
    what: "Like the MA, but recent candles count more than older ones, so it turns sooner when the price changes direction. The 9, 21, 50 and 200 EMAs are the ones most traders watch.",
    how: "Use it like an MA: a quick way to see the trend. A fast EMA crossing above a slow one (say 9 over 21) is a common sign a new uptrend may be starting. Add it twice to see the cross.",
    pane: "price",
    params: [period(50)],
    color: "#ff6d00",
    label: (p) => `EMA ${p.period}`,
  },
  wma: {
    name: "Weighted moving average (WMA)",
    group: "Trend",
    short: "A moving average where each newer candle counts a bit more.",
    what: "The newest close counts 20 times, the one before 19 times, and so on down to 1. It sits between the MA (slow) and the EMA (fast).",
    how: "Use it like any moving average. Some traders prefer it because it follows the price closely without jumping around as much as a short EMA.",
    pane: "price",
    params: [period(20)],
    color: "#00acc1",
    label: (p) => `WMA ${p.period}`,
  },
  vwap: {
    name: "VWAP",
    group: "Trend",
    short: "Today's average price, weighted by how much traded at each price.",
    what: "Volume Weighted Average Price. It starts fresh every day (UTC) and shows the average price everyone paid today, giving more weight to prices where lots traded.",
    how: "Day traders' favourite line: above VWAP buyers are in control today, below it sellers are. Price often comes back to test it. Best on intraday charts (1m to 1h).",
    pane: "price",
    params: [],
    color: "#e91e63",
    label: () => "VWAP",
  },
  supertrend: {
    name: "Supertrend",
    group: "Trend",
    short: "A trailing line that flips sides when the trend changes.",
    what: "A line a few ATRs away from the price: under the candles in an uptrend, above them in a downtrend. When a candle closes through it, it flips.",
    how: "Simple trend filter: only look for buys while it's under the price. Many traders also use it as a trailing stop loss.",
    pane: "price",
    params: [
      period(10, "Candles for its ATR."),
      { ...mult(3, "Distance (ATR)"), hint: "Bigger = fewer flips, slower to react." },
    ],
    color: "#2962ff",
    label: (p) => `Supertrend ${p.period} ${p.mult}`,
  },
  psar: {
    name: "Parabolic SAR",
    group: "Trend",
    short: "Dots that follow the trend and jump sides when it reverses.",
    what: "Stop And Reverse: dots below the candles in an uptrend that speed up as the trend goes on; when price touches them they jump above the candles.",
    how: "Used as a trailing stop: in a long trade, move your stop to the dot each candle. Works in trends, gives many false flips in sideways markets.",
    pane: "price",
    params: [
      { key: "step", label: "Step", def: 0.02, min: 0.001, max: 0.5, step: 0.01 },
      { key: "max", label: "Max", def: 0.2, min: 0.01, max: 1, step: 0.01 },
    ],
    color: "#7e57c2",
    label: (p) => `SAR ${p.step} ${p.max}`,
  },
  ichimoku: {
    name: "Ichimoku Cloud",
    group: "Trend",
    short: "A full trend system: two fast lines plus a 'cloud' ahead of the price.",
    what: "Conversion line (9) and base line (26) are mid-points of recent ranges. Span A and B (the cloud) are drawn 26 candles ahead. The lagging line is today's close drawn 26 candles back.",
    how: "Price above the cloud: uptrend; below: downtrend; inside: no clear trend. A thick cloud is strong support or resistance. Takes practice, so try it on a daily chart first.",
    pane: "price",
    params: [
      { key: "conv", label: "Conversion", def: 9, min: 1, max: 200, step: 1 },
      { key: "base", label: "Base", def: 26, min: 1, max: 200, step: 1 },
      { key: "spanB", label: "Span B", def: 52, min: 1, max: 300, step: 1 },
      { key: "shift", label: "Shift", def: 26, min: 1, max: 200, step: 1 },
    ],
    color: "#2962ff",
    label: (p) => `Ichimoku ${p.conv} ${p.base} ${p.spanB}`,
  },

  // ---- Bands and channels ----
  bb: {
    name: "Bollinger Bands",
    group: "Bands and channels",
    short: "A band around the price that widens when markets get jumpy.",
    what: "A 20-candle moving average with a line above and below it, two 'standard deviations' away. About 95% of closes land inside the band.",
    how: "A narrow band means a quiet market (often before a big move). Touching the top band isn't a sell signal by itself: in strong trends price can ride the band.",
    pane: "price",
    params: [period(20), { ...mult(2), hint: "How many standard deviations away the bands sit." }],
    color: "#089981",
    label: (p) => `BB ${p.period} ${p.mult}`,
  },
  keltner: {
    name: "Keltner Channels",
    group: "Bands and channels",
    short: "An EMA with bands a few ATRs away: smoother than Bollinger.",
    what: "A 20 EMA in the middle with bands 2 ATRs above and below. Because it uses ATR, the bands widen and narrow more calmly than Bollinger Bands.",
    how: "A close outside the channel shows a strong push. When Bollinger Bands squeeze inside the Keltner Channel, a big move often follows (the 'squeeze').",
    pane: "price",
    params: [
      period(20),
      mult(2, "Width (ATR)"),
      { key: "atr", label: "ATR", def: 10, min: 1, max: 200, step: 1 },
    ],
    color: "#00897b",
    label: (p) => `KC ${p.period} ${p.mult}`,
  },
  donchian: {
    name: "Donchian Channels",
    group: "Bands and channels",
    short: "The highest high and lowest low of the last few candles.",
    what: "The top line is the highest price of the last 20 candles, the bottom the lowest, the middle halfway between.",
    how: "Breakout traders buy when price makes a new 20-candle high (the classic 'Turtle' rule). The channel also shows recent support and resistance at a glance.",
    pane: "price",
    params: [period(20)],
    color: "#5c6bc0",
    label: (p) => `DC ${p.period}`,
  },

  // ---- Levels ----
  pivots: {
    name: "Pivot points",
    group: "Levels",
    short: "Today's key levels, worked out from yesterday's high, low and close.",
    what: "The pivot (P) is the average of the last period's high, low and close. R1-R3 above and S1-S3 below are possible resistance and support. Daily levels on intraday charts, weekly on daily, monthly on weekly.",
    how: "Many traders watch the same levels, so price often reacts at them. Above P leans bullish for the day, below P bearish. Use them for targets and stops.",
    pane: "price",
    params: [],
    color: "#f57c00",
    label: () => "Pivots",
  },

  // ---- Momentum ----
  rsi: {
    name: "Relative Strength Index (RSI)",
    group: "Momentum",
    short: "A 0-100 gauge of how strongly price has been rising or falling.",
    what: "Compares the size of recent up-moves with recent down-moves over the last 14 candles. Above 70 is called 'overbought', below 30 'oversold'. The optional smoothing line is a moving average OF the RSI.",
    how: "Overbought doesn't mean 'sell now': strong trends stay overbought for a long time. It's most useful for spotting moves that are running out of steam. RSI crossing its smoothing line shows momentum turning.",
    pane: "own",
    params: [
      period(14),
      {
        key: "ma",
        label: "Smoothing",
        def: 0,
        min: 0,
        max: 200,
        step: 1,
        hint: "A moving average of the RSI itself. 0 = off; 14 is common.",
      },
    ],
    color: "#7e57c2",
    label: (p) => `RSI ${p.period}`,
  },
  macd: {
    name: "MACD",
    group: "Momentum",
    short: "Shows when momentum is building or fading.",
    what: "The gap between a fast (12) and slow (26) EMA, plus a 'signal' line (a 9 EMA of that gap). The bars show the difference between the two lines.",
    how: "Bars growing above zero: upward momentum is building. MACD crossing above its signal line is a common buy signal; below, a sell signal. It lags price, so it confirms rather than predicts.",
    pane: "own",
    params: [
      { key: "fast", label: "Fast", def: 12, min: 1, max: 200, step: 1 },
      { key: "slow", label: "Slow", def: 26, min: 1, max: 300, step: 1 },
      { key: "signal", label: "Signal", def: 9, min: 1, max: 100, step: 1 },
    ],
    color: "#2962ff",
    label: (p) => `MACD ${p.fast} ${p.slow} ${p.signal}`,
  },
  stoch: {
    name: "Stochastic",
    group: "Momentum",
    short: "Where the price closed within its recent range, 0 to 100.",
    what: "100 means the close was at the highest price of the last 14 candles, 0 at the lowest. %K is that reading smoothed; %D is the average of %K. Above 80 is 'overbought', below 20 'oversold'.",
    how: "Like RSI, it works best in sideways markets: %K crossing above %D below 20 can mark a turn up. In strong trends it stays high (or low) for a long time, so don't fight the trend with it.",
    pane: "own",
    params: [
      { key: "k", label: "%K", def: 14, min: 1, max: 200, step: 1 },
      { key: "smooth", label: "Smooth", def: 3, min: 1, max: 50, step: 1 },
      { key: "d", label: "%D", def: 3, min: 1, max: 50, step: 1 },
    ],
    color: "#2962ff",
    label: (p) => `Stoch ${p.k} ${p.smooth} ${p.d}`,
  },
  cci: {
    name: "Commodity Channel Index (CCI)",
    group: "Momentum",
    short: "How far price has stretched from its average. Above 100 is a strong push.",
    what: "Compares the typical price (high + low + close, divided by 3) with its 20-candle average. Most readings land between −100 and +100.",
    how: "Above +100: unusually strong buying; below −100: unusually strong selling. Trend traders buy when it climbs above +100; others fade the extremes in sideways markets.",
    pane: "own",
    params: [period(20)],
    color: "#00acc1",
    label: (p) => `CCI ${p.period}`,
  },
  williams: {
    name: "Williams %R",
    group: "Momentum",
    short: "Like Stochastic, from 0 (top of the range) to −100 (bottom).",
    what: "Where the close sits within the high-low range of the last 14 candles. Above −20 is 'overbought', below −80 'oversold'.",
    how: "Use it like Stochastic or RSI: it's quick to react, so it's popular for timing entries inside a trend you've already spotted.",
    pane: "own",
    params: [period(14)],
    color: "#8e24aa",
    label: (p) => `%R ${p.period}`,
  },
  roc: {
    name: "Rate of change (ROC)",
    group: "Momentum",
    short: "How much the price moved over the last few candles, in %.",
    what: "Today's close compared with the close 10 candles ago, as a percentage. Above zero: price is higher than it was; below: lower.",
    how: "Crossing above zero shows momentum turning up. A price making new highs while ROC makes lower highs warns the move is tiring.",
    pane: "own",
    params: [period(10)],
    color: "#3949ab",
    label: (p) => `ROC ${p.period}`,
  },
  adx: {
    name: "ADX and DMI",
    group: "Momentum",
    short: "How STRONG the trend is (not which way). Above 25 = trending.",
    what: "ADX measures trend strength from 0 to 100. +DI and −DI show whether buyers or sellers are stronger. They come from comparing each candle's high and low with the one before.",
    how: "ADX above 25: a real trend, so trend tools work better. Below 20: sideways, so range tools work better. +DI above −DI leans up.",
    pane: "own",
    params: [period(14)],
    color: "#ff6d00",
    label: (p) => `ADX ${p.period}`,
  },

  // ---- Volatility ----
  atr: {
    name: "Average True Range (ATR)",
    group: "Volatility",
    short: "How far price usually moves in one candle.",
    what: "The average size of the last 14 candles, counting any gap from the previous close. It says nothing about direction, only how lively the market is.",
    how: "Use it to place your stop: a stop closer than about 1 ATR is often hit by normal wiggles. A rising ATR means bigger moves, so a smaller size keeps your risk the same.",
    pane: "own",
    params: [period(14)],
    color: "#d81b60",
    label: (p) => `ATR ${p.period}`,
  },

  // ---- Volume ----
  obv: {
    name: "On-balance volume (OBV)",
    group: "Volume",
    short: "Running total of volume: up candles add, down candles subtract.",
    what: "Each candle that closes higher adds its volume, each lower one subtracts it. The number itself doesn't matter, only which way the line is going.",
    how: "OBV rising while price is flat can mean buyers are quietly stepping in. Crypto only: forex feeds have no real volume.",
    pane: "own",
    params: [],
    color: "#546e7a",
    label: () => "OBV",
  },
};

export const INDICATOR_TYPES = Object.keys(INDICATORS) as IndicatorType[];
export const GROUPS: IndicatorGroup[] = [
  "Trend",
  "Bands and channels",
  "Levels",
  "Momentum",
  "Volatility",
  "Volume",
];

/** Colours for a second, third... copy of the same indicator. */
export const EXTRA_COLORS = [
  "#2962ff",
  "#ff6d00",
  "#7e57c2",
  "#00acc1",
  "#e91e63",
  "#f9a825",
  "#5c6bc0",
  "#8d6e63",
];

export type Indicator = {
  id: string;
  type: IndicatorType;
  params: Record<string, number>;
  color: string;
  hidden?: boolean;
};

/** Generous, but stops a runaway list from freezing the chart. */
export const MAX_INDICATORS = 30;

const uid = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function defaultParams(type: IndicatorType): Record<string, number> {
  return Object.fromEntries(INDICATORS[type].params.map((p) => [p.key, p.def]));
}

/** Keep a setting in its range, rounded to its step. */
export function clampParam(type: IndicatorType, key: string, v: number): number {
  const p = INDICATORS[type].params.find((x) => x.key === key);
  if (!p || !Number.isFinite(v)) return p?.def ?? 0;
  const decimals = p.step < 1 ? String(p.step).split(".")[1].length : 0;
  const r = Number(v.toFixed(decimals));
  return Math.min(p.max, Math.max(p.min, r));
}

/** A new indicator with default settings; a repeat of a type gets a fresh colour. */
export function newIndicator(type: IndicatorType, existing: Indicator[]): Indicator {
  const used = new Set(existing.map((i) => i.color));
  const def = INDICATORS[type].color;
  const color = !used.has(def) ? def : (EXTRA_COLORS.find((c) => !used.has(c)) ?? def);
  return { id: uid(), type, params: defaultParams(type), color };
}

/** An indicator without its id (for templates). */
export function withoutId(i: Indicator): Omit<Indicator, "id"> {
  const copy: Partial<Indicator> = { ...i };
  delete copy.id;
  return copy as Omit<Indicator, "id">;
}

export const indicatorLabel = (i: Indicator) => INDICATORS[i.type].label(i.params);

function clean(x: unknown): Indicator | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<Indicator>;
  if (!o.type || !(o.type in INDICATORS)) return null;
  const params = defaultParams(o.type);
  for (const k of Object.keys(params)) {
    const v = o.params?.[k];
    if (typeof v === "number") params[k] = clampParam(o.type, k, v);
  }
  return {
    id: typeof o.id === "string" ? o.id : uid(),
    type: o.type,
    params,
    color:
      typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color)
        ? o.color
        : INDICATORS[o.type].color,
    ...(o.hidden ? { hidden: true } : {}),
  };
}

/** Saved list (new format), or the old { sma: { on, period } } settings converted. */
export function readIndicators(raw: string): Indicator[] {
  let saved: unknown;
  try {
    saved = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (Array.isArray(saved))
    return saved
      .map(clean)
      .filter((i): i is Indicator => i !== null)
      .slice(0, MAX_INDICATORS);
  if (!saved || typeof saved !== "object") return [];
  // Old format: one of each, switched on or off.
  const out: Indicator[] = [];
  for (const [type, v] of Object.entries(saved as Record<string, Record<string, unknown>>)) {
    if (!(type in INDICATORS) || !v || v.on !== true) continue;
    const i = clean({ id: `old-${type}`, type, params: v });
    if (i) out.push(i);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Templates: a named set of indicators, applied in one click
// ---------------------------------------------------------------------------

export type IndicatorTemplate = {
  name: string;
  indicators: Omit<Indicator, "id">[];
  /** Vela's own indicators in the set (only the Vela chart draws them). */
  vela?: VelaStudy[];
  builtIn?: boolean;
};

const t = (type: IndicatorType, params: Record<string, number> = {}, color?: string) => ({
  type,
  params: { ...defaultParams(type), ...params },
  color: color ?? INDICATORS[type].color,
});

/** Ready-made sets for beginners (they can't be deleted, only copied). */
export const STARTER_TEMPLATES: IndicatorTemplate[] = [
  {
    name: "Trend follower",
    builtIn: true,
    indicators: [
      t("ema", { period: 50 }, "#ff6d00"),
      t("ema", { period: 200 }, "#2962ff"),
      t("adx"),
    ],
  },
  {
    name: "Day trader",
    builtIn: true,
    indicators: [
      t("vwap"),
      t("ema", { period: 9 }, "#f9a825"),
      t("ema", { period: 21 }, "#2962ff"),
      t("rsi"),
    ],
  },
  {
    name: "Momentum",
    builtIn: true,
    indicators: [t("rsi", { ma: 14 }), t("macd")],
  },
  {
    name: "Squeeze (volatility)",
    builtIn: true,
    indicators: [t("bb"), t("keltner"), t("atr")],
  },
];

export function readTemplates(raw: string): IndicatorTemplate[] {
  try {
    const list = raw ? (JSON.parse(raw) as IndicatorTemplate[]) : [];
    if (!Array.isArray(list)) return [];
    return list
      .filter((x) => x && typeof x.name === "string" && Array.isArray(x.indicators))
      .map((x) => ({
        name: x.name.slice(0, 40),
        indicators: x.indicators
          .map(clean)
          .filter((i): i is Indicator => i !== null)
          .map((i) => withoutId(i)),
        ...(x.vela ? { vela: readVelaStudies(JSON.stringify(x.vela)) } : {}),
      }));
  } catch {
    return [];
  }
}

/** A template's indicators with fresh ids, ready for the chart. */
export const fromTemplate = (tpl: IndicatorTemplate): Indicator[] =>
  tpl.indicators.map((i) => ({ ...i, params: { ...i.params }, id: uid() }));
