/**
 * The News page watchlist: indices, stocks, commodities and forex (crypto
 * comes live from Binance, like on the Trade screen). Pure: no I/O.
 *
 * Prices: Yahoo Finance's public chart data, fetched on our server
 * (news-sources.ts) and cached for a minute. It works without the OANDA key,
 * so the News page always has forex prices. Watch only: Jaguar trades crypto
 * and forex; stocks, indices and commodities are here to follow the market.
 */

export type WatchGroup = "indices" | "stocks" | "commodities" | "forex";

export type WatchItem = {
  /** Our id, also used for the icon: "AAPL", "SPX", "GOLD", "EUR_USD"... */
  id: string;
  /** Yahoo Finance symbol. */
  yahoo: string;
  /** Short code on the chip: "AAPL", "EURUSD". */
  code: string;
  name: string;
  group: WatchGroup;
  /** Unit after the price ("USD / SHARE", "JPY", "POINT", "USD / BBL"). */
  unit: string;
  /** The Jaguar market to open on the Trade screen, when we trade it. */
  trade?: string;
  /** Words that mean a headline is about it. */
  words: RegExp;
};

export const WATCHLIST: WatchItem[] = [
  {
    id: "SPX",
    yahoo: "^GSPC",
    code: "SPX",
    name: "S&P 500 Index",
    group: "indices",
    unit: "POINT",
    words: /\b(s&p( 500)?|spx|wall street|us stocks)\b/i,
  },
  {
    id: "NDX",
    yahoo: "^NDX",
    code: "NDX",
    name: "Nasdaq 100 Index",
    group: "indices",
    unit: "POINT",
    words: /\b(nasdaq|ndx|tech stocks)\b/i,
  },
  {
    id: "DJI",
    yahoo: "^DJI",
    code: "DJI",
    name: "Dow Jones Industrial Average",
    group: "indices",
    unit: "POINT",
    words: /\b(dow( jones)?|djia)\b/i,
  },
  {
    id: "VIX",
    yahoo: "^VIX",
    code: "VIX",
    name: "Volatility (fear) Index",
    group: "indices",
    unit: "POINT",
    words: /\b(vix|volatility)\b/i,
  },
  {
    id: "DXY",
    yahoo: "DX-Y.NYB",
    code: "DXY",
    name: "U.S. Dollar Index",
    group: "indices",
    unit: "POINT",
    words: /\b(dxy|dollar index|greenback)\b/i,
  },

  {
    id: "AAPL",
    yahoo: "AAPL",
    code: "AAPL",
    name: "Apple Inc",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(apple|aapl|iphone)\b/i,
  },
  {
    id: "MSFT",
    yahoo: "MSFT",
    code: "MSFT",
    name: "Microsoft Corp",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(microsoft|msft)\b/i,
  },
  {
    id: "NVDA",
    yahoo: "NVDA",
    code: "NVDA",
    name: "NVIDIA Corp",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(nvidia|nvda|jensen huang)\b/i,
  },
  {
    id: "TSLA",
    yahoo: "TSLA",
    code: "TSLA",
    name: "Tesla, Inc.",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(tesla|tsla)\b/i,
  },
  {
    id: "AMZN",
    yahoo: "AMZN",
    code: "AMZN",
    name: "Amazon.com, Inc.",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(amazon|amzn)\b/i,
  },
  {
    id: "GOOGL",
    yahoo: "GOOGL",
    code: "GOOGL",
    name: "Alphabet (Google)",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(alphabet|google|googl)\b/i,
  },
  {
    id: "META",
    yahoo: "META",
    code: "META",
    name: "Meta Platforms",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(meta platforms|facebook|instagram|zuckerberg)\b/i,
  },
  {
    id: "NFLX",
    yahoo: "NFLX",
    code: "NFLX",
    name: "Netflix, Inc.",
    group: "stocks",
    unit: "USD / SHARE",
    words: /\b(netflix|nflx)\b/i,
  },

  {
    id: "GOLD",
    yahoo: "GC=F",
    code: "GOLD",
    name: "Gold",
    group: "commodities",
    unit: "USD / OZ",
    trade: "XAU_USD",
    words: /\b(gold|xau)\b/i,
  },
  {
    id: "SILVER",
    yahoo: "SI=F",
    code: "SILVER",
    name: "Silver",
    group: "commodities",
    unit: "USD / OZ",
    words: /\b(silver|xag)\b/i,
  },
  {
    id: "OIL",
    yahoo: "CL=F",
    code: "USOIL",
    name: "WTI Crude Oil",
    group: "commodities",
    unit: "USD / BBL",
    words: /\b(oil|crude|wti|brent|opec)\b/i,
  },

  {
    id: "EUR_USD",
    yahoo: "EURUSD=X",
    code: "EURUSD",
    name: "Euro / U.S. Dollar",
    group: "forex",
    unit: "USD",
    trade: "EUR_USD",
    words: /\b(eur\/?usd|euro)\b/i,
  },
  {
    id: "GBP_USD",
    yahoo: "GBPUSD=X",
    code: "GBPUSD",
    name: "British Pound / U.S. Dollar",
    group: "forex",
    unit: "USD",
    trade: "GBP_USD",
    words: /\b(gbp\/?usd|pound|sterling|cable)\b/i,
  },
  {
    id: "USD_JPY",
    yahoo: "JPY=X",
    code: "USDJPY",
    name: "U.S. Dollar / Japanese Yen",
    group: "forex",
    unit: "JPY",
    trade: "USD_JPY",
    words: /\b(usd\/?jpy|yen)\b/i,
  },
  {
    id: "AUD_USD",
    yahoo: "AUDUSD=X",
    code: "AUDUSD",
    name: "Australian Dollar / U.S. Dollar",
    group: "forex",
    unit: "USD",
    trade: "AUD_USD",
    words: /\b(aud\/?usd|aussie|australian dollar)\b/i,
  },
  {
    id: "NZD_USD",
    yahoo: "NZDUSD=X",
    code: "NZDUSD",
    name: "New Zealand Dollar / U.S. Dollar",
    group: "forex",
    unit: "USD",
    trade: "NZD_USD",
    words: /\b(nzd\/?usd|kiwi|new zealand dollar)\b/i,
  },
  {
    id: "USD_CAD",
    yahoo: "CAD=X",
    code: "USDCAD",
    name: "U.S. Dollar / Canadian Dollar",
    group: "forex",
    unit: "CAD",
    trade: "USD_CAD",
    words: /\b(usd\/?cad|loonie|canadian dollar)\b/i,
  },
  {
    id: "USD_CHF",
    yahoo: "CHF=X",
    code: "USDCHF",
    name: "U.S. Dollar / Swiss Franc",
    group: "forex",
    unit: "CHF",
    trade: "USD_CHF",
    words: /\b(usd\/?chf|swiss franc)\b/i,
  },
];

export const GROUP_LABELS: Record<WatchGroup | "crypto", string> = {
  indices: "Indices",
  stocks: "Stocks",
  commodities: "Commodities",
  forex: "Forex",
  crypto: "Crypto",
};

export type Quote = {
  id: string;
  price: number;
  /** Yesterday's close, for the day's change. */
  previousClose: number;
  volume: number;
};

/** Change since yesterday's close: amount and percent. */
export function dayChange(q: Pick<Quote, "price" | "previousClose">) {
  const chg = q.price - q.previousClose;
  return { chg, pct: q.previousClose ? (chg / q.previousClose) * 100 : 0 };
}

/** Read one Yahoo chart answer into a quote (null if it has no price). */
export function parseYahooChart(id: string, raw: unknown): Quote | null {
  const meta = (raw as { chart?: { result?: { meta?: Record<string, unknown> }[] } })?.chart
    ?.result?.[0]?.meta;
  const price = Number(meta?.regularMarketPrice);
  const prev = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(prev) || prev <= 0) return null;
  const volume = Number(meta?.regularMarketVolume);
  return { id, price, previousClose: prev, volume: Number.isFinite(volume) ? volume : 0 };
}

/** 10.61M, 719.04M, 3.48B, 158.37K. */
export function compactNumber(n: number): string {
  if (!n) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return String(Math.round(n));
}
