/**
 * Our OWN shape for a market quote.
 *
 * We never pass raw API responses (Binance, OANDA, Alpaca...) to components.
 * Each provider is converted into this type first, so the UI doesn't care
 * where the data came from and adding a new market doesn't touch components.
 */
export type Quote = {
  symbol: string; // provider symbol, e.g. "BTCUSDT"
  displayName: string; // what users see, e.g. "BTC/USD"
  price: number;
  changePercent24h: number; // 1.25 means +1.25%
};
