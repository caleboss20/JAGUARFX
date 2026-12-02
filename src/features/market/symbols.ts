/**
 * Symbols we show on the homepage ticker.
 *
 * Kept in a separate, dependency-free file so BOTH the server (initial fetch)
 * and the client (live WebSocket) can import it without pulling server code
 * into the browser bundle.
 */
export const TICKER_SYMBOLS = [
  { symbol: "BTCUSDT", displayName: "BTC/USD" },
  { symbol: "ETHUSDT", displayName: "ETH/USD" },
  { symbol: "SOLUSDT", displayName: "SOL/USD" },
  { symbol: "BNBUSDT", displayName: "BNB/USD" },
  { symbol: "XRPUSDT", displayName: "XRP/USD" },
  { symbol: "DOGEUSDT", displayName: "DOGE/USD" },
] as const;

/**
 * Binance's public market-data mirror ("binance.vision").
 * Unlike api.binance.com it isn't geo-blocked, which matters because our
 * servers (e.g. Vercel) may run in regions Binance restricts.
 * No API key is needed: this is read-only public price data.
 */
export const BINANCE_REST_URL = "https://data-api.binance.vision/api/v3";
export const BINANCE_WS_URL = "wss://data-stream.binance.vision/stream";
