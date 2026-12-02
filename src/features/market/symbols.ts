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

export type MarketInfo = (typeof TICKER_SYMBOLS)[number];

/** Look up a supported market by its provider symbol ("BTCUSDT"). */
export function marketInfo(symbol: string): MarketInfo | undefined {
  return TICKER_SYMBOLS.find((s) => s.symbol === symbol);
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

export type TradeInterval = (typeof TRADE_INTERVALS)[number]["value"];
