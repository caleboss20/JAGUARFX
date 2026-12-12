/**
 * The indicators that come with Vela, as Jaguar lists and saves them.
 *
 * Vela computes and draws every one of these; nothing here is our own maths.
 * This file only holds the plain-English line for each, the group it sits in,
 * and the list you've put on the chart (saved as "jaguar-vela-indicators"):
 *   [{ id, type: "rsi", inputs: { length: 21 }, hidden? }]
 * `inputs` keeps only what you changed from Vela's defaults.
 *
 * The list was read from Vela 0.10's own catalogue. After an upgrade, compare it
 * with `chart.availableNativeIndicators()` and add what's new.
 */
import type { InputValue } from "@luxalgo/vela";

export const VELA_INDICATORS_KEY = "jaguar-vela-indicators";
/** Each one draws on every chart, so a runaway list would slow the page. */
export const MAX_VELA_INDICATORS = 20;

export type VelaStudy = {
  id: string;
  type: string;
  inputs: Record<string, InputValue>;
  hidden?: boolean;
};

export const VELA_GROUPS = [
  "Moving averages",
  "Trend",
  "Bands and channels",
  "Levels",
  "Momentum",
  "Volatility",
  "Volume",
  "Compare markets",
] as const;
export type VelaGroup = (typeof VELA_GROUPS)[number];
export type VelaIndicatorInfo = { type: string; name: string; group: VelaGroup; short: string };

/** type | name | what it tells you */
const LIST: Record<VelaGroup, string> = {
  "Moving averages": `
sma|Simple Moving Average|The average closing price of the last candles. Smooths out noise.
ema|Exponential Moving Average|A moving average that reacts faster to the newest prices.
moving-average|Moving Average (pick the type)|One or two averages of any kind: simple, exponential, Hull and more.
rma|Smoothed Moving Average|A slow, calm average. RSI and ATR use it inside.
zlema|Zero-Lag Moving Average|An exponential average corrected to trail the price less.
vidya|Variable Index Dynamic Average|Speeds up in strong moves and slows down in quiet ones.
lsma|Least Squares Moving Average|Where a straight line through the last candles ends.
moving-average-double|Moving Average Double|Two averages in one, a fast and a slow.
moving-average-triple|Moving Average Triple|Three averages in one: fast, medium and slow.
moving-average-multiple|Moving Average Multiple|A whole set of averages at once.
guppy-multiple-moving-average|Guppy Multiple Moving Average|Twelve averages: short-term traders against long-term ones.
ma-cross|MA Cross|Two simple averages, marked where they cross.
ema-cross|EMA Cross|Two exponential averages, marked where they cross.
ma-with-ema-cross|MA with EMA Cross|A simple and an exponential average, marked where they cross.`,
  Trend: `
supertrend|SuperTrend|One line that flips side when the trend turns.
ichimoku-cloud|Ichimoku Cloud|Trend, support and resistance in one picture.
parabolic-sar|Parabolic SAR|Dots that follow the trend and can trail a stop.
average-directional-index|Average Directional Index|How strong the trend is, not which way it goes.
aroon|Aroon|How long since the last high and the last low.
vortex-indicator|Vortex Indicator|Two lines: upward movement against downward movement.
trend-strength-index|Trend Strength Index|How closely price sticks to a straight trend.
linear-regression-slope|Linear Regression Slope|How steep the recent trend is.
williams-alligator|Williams Alligator|Three averages: apart in a trend, tangled in a range.
gator-oscillator|Gator Oscillator|Shows the Alligator's lines opening and closing.
chandelier-exit|Chandelier Exit|A trailing stop set a distance from the recent high or low.
chande-kroll-stop|Chande Kroll Stop|Trailing stop levels for long and short trades.
volatility-index|Volatility Index|A trailing stop line that flips with the trend.
majority-rule|Majority Rule|The share of recent candles that rose.
chop-zone|Chop Zone|Colours that separate trending from choppy markets.`,
  "Bands and channels": `
bollinger-bands|Bollinger Bands|An average with bands that widen when price moves more.
percent-b|Bollinger Bands %B|Where price sits inside the Bollinger Bands.
bandwidth|Bollinger Bands Width|How wide the Bollinger Bands are. Narrow means quiet.
keltner-channels|Keltner Channels|Bands around an average, sized by the usual candle range.
donchian-channels|Donchian Channels|The highest high and lowest low of the last candles.
ma-envelope|Moving Average Envelope|An average with bands a fixed percent away.
moving-average-channel|Moving Average Channel|Averages of the highs and of the lows.
standard-error-bands|Standard Error Bands|Bands that tighten when the trend is clean.`,
  Levels: `
pivot-points|Pivot Points Standard|Support and resistance worked out from the last period.
52-week-high-low|52-Week High/Low|The highest and lowest price of the past year.
zigzag|ZigZag|Joins the big swings. The last leg can still change.
williams-fractal|Williams Fractal|Marks small turning points, highs and lows.
vpvr|Visible Range Volume Profile|Which prices traded the most on the part you can see.
vwap|Volume Weighted Average Price|The average price paid, counting volume. Day traders watch it.
median-price|Median Price|The middle of each candle's high and low.
typical-price|Typical Price|The average of each candle's high, low and close.
average-price|Average Price|The average of each candle's open, high, low and close.`,
  Momentum: `
rsi|Relative Strength Index|Speed of recent gains against losses, from 0 to 100.
macd|MACD|The gap between a fast and a slow average.
stochastic|Stochastic|Where the close sits inside the recent range.
stochastic-rsi|Stochastic RSI|The same idea applied to RSI. Quick and jumpy.
commodity-channel-index|Commodity Channel Index|How far price is from its usual average.
williams-percent-r|Williams %R|How close price is to the recent high.
rate-of-change|Rate of Change|The percent change over the last candles.
momentum|Momentum|Today's price minus the price some candles ago.
awesome-oscillator|Awesome Oscillator|Short-term momentum against longer-term momentum.
accelerator-oscillator|Accelerator Oscillator|Whether that momentum is speeding up or slowing down.
ultimate-oscillator|Ultimate Oscillator|Momentum over three time spans in one line.
ppo|Percentage Price Oscillator|MACD in percent, so markets can be compared.
trix|TRIX|Change in a triple-smoothed average. Filters small moves.
true-strength-index|True Strength Index|Double-smoothed momentum with a signal line.
smi-ergodic|SMI Ergodic Oscillator|A smoothed momentum line with a signal line.
schaff-trend-cycle|Schaff Trend Cycle|A faster take on MACD, from 0 to 100.
know-sure-thing|Know Sure Thing|Four rates of change added together.
coppock-curve|Coppock Curve|A slow line made for spotting long-term bottoms.
detrended-price-oscillator|Detrended Price Oscillator|Takes the trend out to show the cycles.
chande-momentum-oscillator|Chande Momentum Oscillator|Gains minus losses, from -100 to 100.
connors-rsi|Connors RSI|RSI mixed with streaks, for short-term extremes.
fisher-transform|Fisher Transform|Makes turning points stand out more sharply.
relative-vigor-index|Relative Vigor Index|Whether candles close nearer their high or their low.
relative-volatility-index|Relative Volatility Index|RSI's idea, measured on volatility.
balance-of-power|Balance of Power|Who won each candle, buyers or sellers.
elder-ray|Elder Ray|Bull power and bear power around an average.
ttm-squeeze|TTM Squeeze|Marks quiet periods and the momentum that follows.
accumulative-swing-index|Accumulative Swing Index|A running total of each candle's swing.
rank-correlation-index|Rank Correlation Index|How orderly the rise or fall is.
advance-decline|Advance/Decline|Rising candles against falling ones on this market.`,
  Volatility: `
average-true-range|Average True Range|How far price usually moves in one candle. Good for stops.
historical-volatility|Historical Volatility|How much price has been swinging, as a yearly percent.
volatility-close-to-close|Volatility Close-to-Close|Swings measured between closing prices.
volatility-ohlc|Volatility O-H-L-C|Swings measured with the whole candle.
volatility-zero-trend|Volatility Zero Trend Close-to-Close|Swings measured as if there were no trend.
chaikin-volatility|Chaikin Volatility|Whether candles are getting longer or shorter.
standard-deviation|Standard Deviation|How spread out recent prices are.
standard-error|Standard Error|How far price strays from its straight-line trend.
mass-index|Mass Index|Looks for a widening range before a turn.
ulcer-index|Ulcer Index|How deep and long the drops have been.
choppiness-index|Choppiness Index|High means sideways, low means trending.`,
  Volume: `
on-balance-volume|On Balance Volume|Adds volume on up candles, takes it away on down ones.
money-flow-index|Money Flow Index|RSI that also counts volume.
chaikin-money-flow|Chaikin Money Flow|Whether volume leans to buyers or sellers.
chaikin-oscillator|Chaikin Oscillator|Momentum of the accumulation line.
accumulation-distribution|Accumulation / Distribution|Volume weighted by where each candle closed.
net-volume|Net Volume|Up volume minus down volume.
volume-oscillator|Volume Oscillator|Short-term volume against longer-term volume.
pvo|Percentage Volume Oscillator|MACD, worked out on volume.
price-volume-trend|Price Volume Trend|Volume added up by how much price moved.
ease-of-movement|Ease of Movement|How easily price moves for the volume traded.
force-index|Force Index|Price change multiplied by volume.
klinger-oscillator|Klinger Oscillator|Long-term money flow against short-term.
negative-volume-index|Negative Volume Index|Follows price only when volume falls.
positive-volume-index|Positive Volume Index|Follows price only when volume rises.
volume-flow-indicator|Volume Flow Indicator|A smoother on-balance volume that skips tiny moves.
intraday-intensity|Intraday Intensity|Volume weighted by where the close sits in the candle.`,
  "Compare markets": `
correlation-coefficient|Correlation Coefficient|How closely this market moves with another one you pick.
correlation-log|Correlation - Log|The same, worked out on percent changes of two markets.`,
};

export const VELA_INDICATORS: VelaIndicatorInfo[] = VELA_GROUPS.flatMap((group) =>
  LIST[group]
    .trim()
    .split("\n")
    .map((line) => {
      const [type, name, short] = line.split("|");
      return { type, name, group, short };
    }),
);
const BY_TYPE = new Map(VELA_INDICATORS.map((i) => [i.type, i]));
export const velaIndicator = (type: string) => BY_TYPE.get(type);

const uid = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newVelaStudy = (type: string, inputs: VelaStudy["inputs"] = {}): VelaStudy => ({
  id: uid(),
  type,
  inputs: { ...COMPARE[type], ...inputs },
});

/** Something to compare with from the start; change it in the settings. */
const COMPARE: Record<string, VelaStudy["inputs"]> = {
  "correlation-coefficient": { symbol: "ETHUSDT" },
  "correlation-log": { instrument: "BTCUSDT", instrument2: "ETHUSDT" },
};

const isValue = (v: unknown): v is InputValue =>
  typeof v === "boolean" ||
  (typeof v === "number" && Number.isFinite(v)) ||
  (typeof v === "string" && v.length <= 200);

/** The saved list, with anything unknown or broken left out. */
export function readVelaStudies(raw: string | undefined): VelaStudy[] {
  let list: unknown;
  try {
    list = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: VelaStudy[] = [];
  for (const x of list as Partial<VelaStudy>[]) {
    if (!x || typeof x !== "object" || typeof x.type !== "string" || !BY_TYPE.has(x.type)) continue;
    const id = typeof x.id === "string" && !seen.has(x.id) ? x.id : uid();
    seen.add(id);
    const inputs = Object.fromEntries(
      Object.entries(x.inputs && typeof x.inputs === "object" ? x.inputs : {}).filter(([, v]) =>
        isValue(v),
      ),
    );
    out.push({ id, type: x.type, inputs, ...(x.hidden ? { hidden: true } : {}) });
  }
  return out.slice(0, MAX_VELA_INDICATORS);
}

/** Only the settings that differ from the indicator's own defaults. */
export function changedInputs(
  schema: readonly { key: string; defval: InputValue }[],
  values: Record<string, InputValue>,
): Record<string, InputValue> {
  const out: Record<string, InputValue> = {};
  for (const { key, defval } of schema)
    if (key in values && isValue(values[key]) && values[key] !== defval) out[key] = values[key];
  return out;
}

/** "Relative Strength Index 21": the name, with the first length you changed. */
export function velaStudyLabel(s: VelaStudy): string {
  const name = velaIndicator(s.type)?.name ?? s.type;
  const length = Object.entries(s.inputs).find(([k, v]) => /length/i.test(k) && v !== undefined);
  return length ? `${name} ${length[1]}` : name;
}

/**
 * The whiteboard hides the price, so it hides Vela's indicators too, on the
 * chart only: the saved list keeps each one's own visibility.
 */
export function hiddenStudies(list: VelaStudy[]): VelaStudy[] {
  return list.map((s) => ({ ...s, hidden: true }));
}

/**
 * A change made on the chart while the whiteboard hides everything (an input
 * edited, an indicator removed): save it, but with each indicator's visibility
 * as it was saved, never the whiteboard's "hidden".
 */
export function keepSavedVisibility(fromChart: VelaStudy[], saved: VelaStudy[]): VelaStudy[] {
  return fromChart.map((s) => {
    const rest: VelaStudy = { id: s.id, type: s.type, inputs: s.inputs };
    return saved.find((x) => x.id === s.id)?.hidden ? { ...rest, hidden: true } : rest;
  });
}
