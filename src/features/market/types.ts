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

/** One OHLC candlestick (open / high / low / close + volume) for a time period. */
export type Candle = {
  time: number; // period start, Unix milliseconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

/** One price level in an order book: price and the amount waiting there. */
export type OrderBookLevel = { price: number; size: number };

/** Snapshot of the order book: buyers (bids) and sellers (asks), best price first. */
export type OrderBook = { bids: OrderBookLevel[]; asks: OrderBookLevel[] };

/** 24-hour statistics for one symbol. */
export type MarketStats = {
  last: number;
  changePercent24h: number;
  high24h: number;
  low24h: number;
  /** Traded value over 24h in the quote currency (USD), e.g. 1.27 billion. */
  quoteVolume24h: number;
};
