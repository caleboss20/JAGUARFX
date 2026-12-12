/**
 * Crypto symbols we support today (homepage ticker, symbol search, live store).
 * `name` is the human-readable asset name shown in search results.
 *
 * Kept in a separate, dependency-free file so BOTH the server (initial fetch)
 * and the client (live WebSocket) can import it without pulling server code
 * into the browser bundle.
 */
export const TICKER_SYMBOLS = [
  // `color`: the asset's own recognisable colour, used only for its small coin badge.
  { symbol: "BTCUSDT", displayName: "BTC/USD", name: "Bitcoin", color: "#f7931a" },
  { symbol: "ETHUSDT", displayName: "ETH/USD", name: "Ethereum", color: "#627eea" },
  { symbol: "SOLUSDT", displayName: "SOL/USD", name: "Solana", color: "#9945ff" },
  { symbol: "BNBUSDT", displayName: "BNB/USD", name: "BNB", color: "#e8a90c" },
  { symbol: "XRPUSDT", displayName: "XRP/USD", name: "XRP", color: "#23292f" },
  { symbol: "DOGEUSDT", displayName: "DOGE/USD", name: "Dogecoin", color: "#c2a633" },
  { symbol: "ADAUSDT", displayName: "ADA/USD", name: "Cardano", color: "#0033ad" },
  { symbol: "AVAXUSDT", displayName: "AVAX/USD", name: "Avalanche", color: "#e84142" },
  { symbol: "LINKUSDT", displayName: "LINK/USD", name: "Chainlink", color: "#2a5ada" },
  { symbol: "LTCUSDT", displayName: "LTC/USD", name: "Litecoin", color: "#345d9d" },
] as const;

/**
 * Forex markets (and gold).
 *
 * WHERE THE PRICES COME FROM: Yahoo Finance for the currency pairs and
 * Binance's PAXG for gold, fetched by OUR server (src/features/market/forex-feed.ts).
 * The browser talks to our own routes:
 *   /api/forex/candles  -> chart history
 *   /api/forex/prices   -> latest prices, asked every few seconds
 *
 * `symbol` is the pair written "EUR_USD". Most pairs are quoted in US dollars
 * (XXX/USD), so a price move times the size is already a USD profit or loss,
 * like crypto. USD/CAD is quoted in Canadian dollars (`usdBase`): its profit
 * is converted to dollars with quoteToUsd() below.
 *
 *   pip        the size of one "pip", the unit forex traders count moves in
 *   lotUnits   how many units make one standard lot (100,000 currency units;
 *              gold: 100 ounces)
 *   spreadPips the broker spread we charge on paper, like a Standard account
 */
export const FOREX_SYMBOLS = [
  {
    symbol: "EUR_USD",
    displayName: "EUR/USD",
    name: "Euro vs US Dollar",
    color: "#1d4ed8",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.0,
  },
  {
    symbol: "GBP_USD",
    displayName: "GBP/USD",
    name: "British Pound vs US Dollar",
    color: "#b91c1c",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.3,
  },
  {
    symbol: "AUD_USD",
    displayName: "AUD/USD",
    name: "Australian Dollar vs US Dollar",
    color: "#047857",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.2,
  },
  {
    symbol: "USD_CAD",
    displayName: "USD/CAD",
    name: "US Dollar vs Canadian Dollar",
    color: "#dc2626",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.5,
    // Priced in Canadian dollars: profits are converted back to US dollars.
    usdBase: true,
  },
  // From here: no live exchange feed, so prices come from Yahoo every few
  // seconds (forex-feed.ts). Only pairs with the US dollar on one side, so
  // profits convert with the pair's own price (quoteToUsd).
  {
    symbol: "NZD_USD",
    displayName: "NZD/USD",
    name: "New Zealand Dollar vs US Dollar",
    color: "#0f766e",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.6,
  },
  {
    symbol: "USD_JPY",
    displayName: "USD/JPY",
    name: "US Dollar vs Japanese Yen",
    color: "#be123c",
    // The yen is quoted to 2 decimals, so a pip is 0.01.
    pip: 0.01,
    lotUnits: 100_000,
    spreadPips: 1.2,
    usdBase: true,
  },
  {
    symbol: "USD_CHF",
    displayName: "USD/CHF",
    name: "US Dollar vs Swiss Franc",
    color: "#991b1b",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.5,
    usdBase: true,
  },
  // Cross pairs: no US dollar on either side. Their profit is in the second
  // currency (yen, pounds), turned into dollars with a helper rate (`cross`),
  // see quoteToUsd. Prices from Yahoo every few seconds, like the pairs above.
  {
    symbol: "GBP_JPY",
    displayName: "GBP/JPY",
    name: "British Pound vs Japanese Yen",
    color: "#7c2d12",
    pip: 0.01,
    lotUnits: 100_000,
    spreadPips: 2.5,
    // Yen per dollar: dollars = yen / USD/JPY.
    cross: { via: "USD_JPY", divide: true },
  },
  {
    symbol: "EUR_JPY",
    displayName: "EUR/JPY",
    name: "Euro vs Japanese Yen",
    color: "#1e3a8a",
    pip: 0.01,
    lotUnits: 100_000,
    spreadPips: 1.8,
    cross: { via: "USD_JPY", divide: true },
  },
  {
    symbol: "EUR_GBP",
    displayName: "EUR/GBP",
    name: "Euro vs British Pound",
    color: "#334155",
    pip: 0.0001,
    lotUnits: 100_000,
    spreadPips: 1.2,
    // Dollars per pound: dollars = pounds x GBP/USD.
    cross: { via: "GBP_USD", divide: false },
  },
  {
    symbol: "XAU_USD",
    displayName: "XAU/USD",
    name: "Gold vs US Dollar",
    color: "#a16207",
    pip: 0.1,
    lotUnits: 100,
    spreadPips: 2.5,
    // Not offered for now (the founder, 12 Dec 2026): its price is Binance's PAXG
    // token, about $20 off real spot gold. Kept so old gold trades still show
    // and an open gold trade still closes; it comes back with a real gold feed.
    offered: false,
  },
] as const;

export type MarketKind = "crypto" | "forex";

/** One market of any kind. Forex markets carry their pip, lot and spread. */
export type MarketInfo = {
  symbol: string;
  displayName: string;
  name: string;
  color: string;
  kind: MarketKind;
  pip?: number;
  lotUnits?: number;
  spreadPips?: number;
  /** USD/XXX pairs (USD/CAD): the price is in the other currency, not dollars. */
  usdBase?: boolean;
  /** false: known (old trades still read) but not offered in any list or for new trades. */
  offered?: boolean;
  /**
   * Cross pairs (no dollar in them): the market whose price turns the second
   * currency into dollars. `divide`: dollars = amount / rate (yen and USD/JPY);
   * otherwise dollars = amount x rate (pounds and GBP/USD).
   */
  cross?: { via: string; divide: boolean };
};

/** Every market Jaguar trades: crypto (Binance prices) then forex (Yahoo Finance prices). */
/** Every market Jaguar knows, offered or not (old trades, the journal, open positions). */
export const ALL_MARKETS: readonly MarketInfo[] = [
  ...TICKER_SYMBOLS.map((m) => ({ ...m, kind: "crypto" as const })),
  ...FOREX_SYMBOLS.map((m) => ({ ...m, kind: "forex" as const })),
];

/** The markets you can pick and trade: every list, picker and new trade uses these. */
export const MARKETS: readonly MarketInfo[] = ALL_MARKETS.filter((m) => m.offered !== false);

/** Look up any market Jaguar knows by its provider symbol ("BTCUSDT", "EUR_USD"). */
export function marketInfo(symbol: string): MarketInfo | undefined {
  return ALL_MARKETS.find((s) => s.symbol === symbol);
}

/** Can you open this market and trade it now? (Old ones like gold stay readable, not offered.) */
export function isOffered(symbol: string): boolean {
  return MARKETS.some((s) => s.symbol === symbol);
}

/** True for forex markets (currency pairs and gold). */
export function isForex(symbol: string): boolean {
  return FOREX_SYMBOLS.some((s) => s.symbol === symbol);
}

/**
 * Hours behind UTC in New York on this day: 4 in summer (EDT), 5 in winter
 * (EST). US daylight saving runs from the second Sunday of March to the first
 * Sunday of November (switching at 2am local, which we round to the day).
 */
export function newYorkOffsetHours(now: number): number {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return Date.UTC(y, month, 1 + ((7 - first) % 7) + 7 * (n - 1), 7); // 2am New York
  };
  const summer = now >= nthSunday(2, 2) && now < nthSunday(10, 1) - 3_600_000;
  return summer ? 4 : 5;
}

/** New York wall-clock time as a UTC Date (read it with getUTC*). */
export function newYorkTime(now: number): Date {
  return new Date(now - newYorkOffsetHours(now) * 3_600_000);
}

/**
 * The forex market's weekly hours, like every broker: Sunday 5pm to Friday
 * 5pm New York time (22:00 UTC in winter, 21:00 UTC in summer).
 * No prices move while it's closed, so the Trade screen says so.
 */
export function forexOpen(now: number): boolean {
  const ny = newYorkTime(now);
  const day = ny.getUTCDay(); // 0 = Sunday
  const hour = ny.getUTCHours();
  if (day === 6) return false; // Saturday
  if (day === 5 && hour >= 17) return false; // Friday evening
  if (day === 0 && hour < 17) return false; // Sunday before the open
  return true;
}

/** Units in one standard lot: 100,000 for forex, 100 oz for gold, 1 coin for crypto (as on MT5). */
export function lotUnitsOf(symbol: string | undefined): number {
  const step = sizeStep(symbol);
  return step ? step * 100 : 1;
}

/**
 * The smallest size you can trade, in units. Forex and gold trade in steps of
 * 0.01 lot (a "micro lot": 1,000 currency units, or 1 ounce of gold), like on
 * MT4/MT5. Crypto has no lot step (null): it uses decimals instead.
 */
export function sizeStep(symbol: string | undefined): number | null {
  const m = symbol ? FOREX_SYMBOLS.find((s) => s.symbol === symbol) : undefined;
  return m ? m.lotUnits / 100 : null;
}

/**
 * Binance's public market-data mirror ("binance.vision").
 * Unlike api.binance.com it isn't geo-blocked, which matters because our
 * servers (e.g. Vercel) may run in regions Binance restricts.
 * No API key is needed: this is read-only public price data.
 */
export const BINANCE_REST_URL = "https://data-api.binance.vision/api/v3";
export const BINANCE_WS_URL = "wss://data-stream.binance.vision/stream";
/** Single-stream WebSocket endpoint: wss://.../ws/<stream>, e.g. btcusdt@kline_15m */
export const BINANCE_WS_SINGLE_URL = "wss://data-stream.binance.vision/ws";

/** Chart timeframes we support, with Binance's interval codes and display labels. */
export const CHART_INTERVALS = [
  { value: "1m", label: "1m" },
  { value: "5m", label: "5m" },
  { value: "15m", label: "15m" },
  { value: "1h", label: "1h" },
  { value: "4h", label: "4h" },
  { value: "1d", label: "D" },
] as const;

export type ChartInterval = (typeof CHART_INTERVALS)[number]["value"];

/**
 * The full timeframe list for the Trade page's chart menu, grouped like
 * TradingView's (Minutes / Hours / Days). Every value is a Binance kline
 * interval. `ms` = candle length, used for the "candle closes in" countdown
 * (a month is approximate, so it shows no countdown).
 */
export const TRADE_INTERVALS = [
  // Crypto only: Binance has 1-second candles; forex feeds start at 1 minute.
  { value: "1s", label: "1s", name: "1 second", group: "Seconds", ms: 1_000 },
  { value: "1m", label: "1m", name: "1 minute", group: "Minutes", ms: 60_000 },
  { value: "3m", label: "3m", name: "3 minutes", group: "Minutes", ms: 180_000 },
  { value: "5m", label: "5m", name: "5 minutes", group: "Minutes", ms: 300_000 },
  { value: "15m", label: "15m", name: "15 minutes", group: "Minutes", ms: 900_000 },
  { value: "30m", label: "30m", name: "30 minutes", group: "Minutes", ms: 1_800_000 },
  { value: "1h", label: "1h", name: "1 hour", group: "Hours", ms: 3_600_000 },
  { value: "2h", label: "2h", name: "2 hours", group: "Hours", ms: 7_200_000 },
  { value: "4h", label: "4h", name: "4 hours", group: "Hours", ms: 14_400_000 },
  { value: "6h", label: "6h", name: "6 hours", group: "Hours", ms: 21_600_000 },
  { value: "12h", label: "12h", name: "12 hours", group: "Hours", ms: 43_200_000 },
  { value: "1d", label: "D", name: "1 day", group: "Days", ms: 86_400_000 },
  { value: "3d", label: "3D", name: "3 days", group: "Days", ms: 259_200_000 },
  { value: "1w", label: "W", name: "1 week", group: "Days", ms: 604_800_000 },
  { value: "1M", label: "M", name: "1 month", group: "Months", ms: 0 },
  // Binance has no candles longer than 1 month: these are built on our side by
  // merging monthly candles (quarters Jan/Apr/Jul/Oct, halves Jan/Jul, years).
  { value: "3M", label: "3M", name: "3 months", group: "Months", ms: 0, months: 3 },
  { value: "6M", label: "6M", name: "6 months", group: "Months", ms: 0, months: 6 },
  { value: "12M", label: "12M", name: "12 months", group: "Months", ms: 0, months: 12 },
] as const;

/**
 * A chart timeframe: one of TRADE_INTERVALS, or a custom one like "7m",
 * "45m", "5s", "2d" (see intervalSpec).
 */
export type TradeInterval = string;

/** Candle lengths Binance (and our forex route) serve directly, smallest first. */
const NATIVE = [
  "1s",
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
  "6h",
  "12h",
  "1d",
  "3d",
  "1w",
];
const UNIT_MS = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 } as const;
const UNIT_NAME = { s: "second", m: "minute", h: "hour", d: "day", w: "week" } as const;
const DAY_MS = 86_400_000;

export type IntervalSpec = {
  value: string;
  /** Chip text: "7m", "D", "2D". */
  label: string;
  /** Menu text: "7 minutes". */
  name: string;
  /** Candle length in ms (0 for months, which vary). */
  ms: number;
  /** The candles we fetch and stream. */
  api: string;
  /** How many fetched candles make one of ours (1 = no merging). */
  factor: number;
  /** 3M / 6M / 12M: merged from monthly candles. */
  months?: number;
  /** Seconds charts: crypto only. */
  cryptoOnly: boolean;
  custom: boolean;
};

/** Parse "7m", "45M"... into a number and unit; months ("M") are not custom-able. */
function parseCustom(v: string): { n: number; unit: keyof typeof UNIT_MS } | null {
  const m = /^(\d{1,4})([smhdw])$/.exec(
    v.trim().replace(/D$/, "d").replace(/W$/, "w").replace(/H$/, "h").replace(/S$/, "s"),
  );
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 ? { n, unit: m[2] as keyof typeof UNIT_MS } : null;
}

/** Everything the chart needs to know about a timeframe, or null if it isn't one. */
export function intervalSpec(value: string): IntervalSpec | null {
  const known = TRADE_INTERVALS.find((i) => i.value === value);
  if (known) {
    const months = "months" in known ? known.months : undefined;
    return {
      value,
      label: known.label,
      name: known.name,
      ms: known.ms,
      api: months ? "1M" : value,
      factor: months ?? 1,
      months,
      cryptoOnly: known.group === "Seconds",
      custom: false,
    };
  }
  const c = parseCustom(value);
  if (!c) return null;
  const ms = c.n * UNIT_MS[c.unit];
  if (ms > 52 * UNIT_MS.w) return null; // over a year: use the month timeframes
  // The biggest ready-made candle that fits a whole number of times.
  const base = [...NATIVE].reverse().find((b) => {
    const bm = parseCustom(b)!;
    const len = bm.n * UNIT_MS[bm.unit];
    return len <= ms && ms % len === 0;
  })!;
  const baseMs = parseCustom(base)!.n * UNIT_MS[parseCustom(base)!.unit];
  const unitLabel = c.unit === "d" ? "D" : c.unit === "w" ? "W" : c.unit;
  return {
    value: `${c.n}${c.unit}`,
    label: `${c.n}${unitLabel}`,
    name: `${c.n} ${UNIT_NAME[c.unit]}${c.n === 1 ? "" : "s"}`,
    ms,
    api: base,
    factor: ms / baseMs,
    cryptoOnly: base === "1s",
    custom: true,
  };
}

/** Tidy a typed custom timeframe ("45M" -> "45m"); null if it can't be one. */
export function normalizeInterval(text: string): string | null {
  return intervalSpec(text.trim())?.value ?? null;
}

/**
 * When the candle holding time `t` (ms) starts. Shorter than a day: counted
 * from midnight UTC, so a 7m chart starts fresh each day like TradingView's.
 * A day or longer: counted from 1 Jan 1970.
 */
export function bucketStart(t: number, ms: number): number {
  if (ms >= DAY_MS || DAY_MS % ms === 0) return Math.floor(t / ms) * ms;
  const day = Math.floor(t / DAY_MS) * DAY_MS;
  return day + Math.floor((t - day) / ms) * ms;
}

/** Merge candle rows [time, o, h, l, c, v, ...] into longer candles of `ms`. */
export function mergeCandles<
  R extends [number, string, string, string, string, string, ...unknown[]],
>(rows: R[], ms: number): [number, string, string, string, string, string][] {
  const out: [number, string, string, string, string, string][] = [];
  for (const [t, o, h, l, c, v] of rows) {
    const start = bucketStart(t, ms);
    const last = out.at(-1);
    if (last && last[0] === start) {
      last[2] = String(Math.max(Number(last[2]), Number(h)));
      last[3] = String(Math.min(Number(last[3]), Number(l)));
      last[4] = c;
      last[5] = String(Number(last[5]) + Number(v));
    } else out.push([start, o, h, l, c, v]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Helper rates for cross pairs
// ---------------------------------------------------------------------------

/** A market's price for turning a cross pair's money into dollars, or undefined if unknown. */
export type RateSource = (symbol: string) => number | undefined;

/** Unknown everywhere until a source is set: the browser sets the live one (live-store.ts). */
let rates: RateSource = () => undefined;

/** The live source, set once in the browser. */
export function setLiveRates(source: RateSource) {
  rates = source;
}

/**
 * Work something out with other helper rates: a replay or a backtest uses the
 * helper's price at that moment, not now. Only for synchronous work (the rate
 * can't leak into anything else), and the previous source always comes back.
 */
export function withRates<T>(source: RateSource, work: () => T): T {
  const before = rates;
  rates = source;
  try {
    return work();
  } finally {
    rates = before;
  }
}

/** The helper market a cross pair needs (USD_JPY for GBP/JPY), or null. */
export function helperOf(symbol: string): string | null {
  return marketInfo(symbol)?.cross?.via ?? null;
}

/**
 * Can this market's money be worked out in dollars right now? Always for
 * crypto and dollar pairs; for a cross pair only while its helper rate is
 * known. Orders on a cross pair are refused without it: never guessed.
 */
export function canPriceInUsd(symbol: string): boolean {
  const via = helperOf(symbol);
  if (!via) return true;
  const r = rates(via);
  return r !== undefined && Number.isFinite(r) && r > 0;
}

/**
 * US dollars per 1 unit of the market's price currency.
 *   crypto, XXX/USD   1 (prices are already in dollars)
 *   USD/XXX           1 / price (USD/CAD at 1.40: 1 CAD = $0.714)
 *   cross pairs       through the helper rate: GBP/JPY's yen / USD/JPY,
 *                     EUR/GBP's pounds x GBP/USD
 * NaN for a cross pair whose helper rate is unknown: callers check
 * canPriceInUsd first, so a made-up amount never reaches a balance.
 * Every profit, loss, margin and fee is in quote currency x this = dollars.
 */
export function quoteToUsd(symbol: string | undefined, price: number): number {
  if (!symbol || !(price > 0)) return 1;
  const m = marketInfo(symbol);
  if (m?.cross) {
    const r = rates(m.cross.via);
    if (r === undefined || !Number.isFinite(r) || !(r > 0)) return Number.NaN;
    return m.cross.divide ? 1 / r : r;
  }
  return m?.usdBase ? 1 / price : 1;
}

/** A position's value in US dollars: size x price, converted to dollars. */
export function valueUsd(symbol: string | undefined, size: number, price: number): number {
  return size * price * quoteToUsd(symbol, price);
}

/** A price distance in pips for a forex market (EUR/USD 0.0025 = 25 pips), or null for crypto. */
export function pipsFor(symbol: string, distance: number): number | null {
  const pip = marketInfo(symbol)?.pip;
  return pip ? Math.abs(distance) / pip : null;
}
