/**
 * Crypto symbols we support today (homepage ticker, symbol search, live store).
 * `name` is the human-readable asset name shown in search results.
 *
 * Kept in a separate, dependency-free file so BOTH the server (initial fetch)
 * and the client (live WebSocket) can import it without pulling server code
 * into the browser bundle.
 */
export const TICKER_SYMBOLS = [
  { symbol: "BTCUSDT", displayName: "BTC/USD", name: "Bitcoin" },
  { symbol: "ETHUSDT", displayName: "ETH/USD", name: "Ethereum" },
  { symbol: "SOLUSDT", displayName: "SOL/USD", name: "Solana" },
  { symbol: "BNBUSDT", displayName: "BNB/USD", name: "BNB" },
  { symbol: "XRPUSDT", displayName: "XRP/USD", name: "XRP" },
  { symbol: "DOGEUSDT", displayName: "DOGE/USD", name: "Dogecoin" },
  { symbol: "ADAUSDT", displayName: "ADA/USD", name: "Cardano" },
  { symbol: "AVAXUSDT", displayName: "AVAX/USD", name: "Avalanche" },
  { symbol: "LINKUSDT", displayName: "LINK/USD", name: "Chainlink" },
  { symbol: "LTCUSDT", displayName: "LTC/USD", name: "Litecoin" },
] as const;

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
  { value: "1h", label: "1H" },
  { value: "4h", label: "4H" },
  { value: "1d", label: "1D" },
] as const;

export type ChartInterval = (typeof CHART_INTERVALS)[number]["value"];
