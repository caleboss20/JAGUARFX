/**
 * Server-side market data fetching.
 *
 * `import "server-only"` makes the BUILD FAIL if a Client Component ever
 * imports this file. That protects us later when these functions use
 * secret API keys (broker keys must never reach the browser).
 */
import "server-only";
import { cacheLife } from "next/cache";
import { BINANCE_REST_URL, TICKER_SYMBOLS, type ChartInterval } from "./symbols";
import type { Candle, MarketStats, OrderBook, Quote } from "./types";

/** The subset of Binance's /ticker/24hr response we actually use. */
type BinanceTicker24h = {
  symbol: string;
  lastPrice: string; // Binance sends numbers as strings to avoid precision loss
  priceChangePercent: string;
};

/**
 * Get 24h quotes for the homepage ticker.
 *
 * Caching ('use cache' + cacheLife('minutes')):
 *   The result is shared by ALL visitors and refreshed in the background
 *   every few minutes. So 10,000 visitors = a handful of Binance requests,
 *   not 10,000. It also lets Next.js include the prices in the prerendered
 *   HTML, so the page loads instantly with real numbers.
 *   Second-by-second updates come from the browser's live store (live-store.ts).
 *
 * Returns `null` on failure so the page can show a fallback instead of crashing.
 */
export async function getTickerQuotes(): Promise<Quote[] | null> {
  "use cache";
  cacheLife("minutes");

  const symbols = JSON.stringify(TICKER_SYMBOLS.map((s) => s.symbol));
  const url = `${BINANCE_REST_URL}/ticker/24hr?symbols=${encodeURIComponent(symbols)}`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance responded ${res.status}`);

    const data: BinanceTicker24h[] = await res.json();

    // Convert Binance's format into our own Quote type (see types.ts).
    return TICKER_SYMBOLS.flatMap(({ symbol, displayName }) => {
      const ticker = data.find((t) => t.symbol === symbol);
      if (!ticker) return [];
      return [
        {
          symbol,
          displayName,
          price: Number(ticker.lastPrice),
          changePercent24h: Number(ticker.priceChangePercent),
        },
      ];
    });
  } catch (error) {
    console.error("[market] Failed to load ticker quotes:", error);
    return null;
  }
}

/**
 * Recent candlesticks for one symbol (e.g. for the homepage terminal preview).
 *
 * Cached for everyone with cacheLife('minutes'), same reasoning as getTickerQuotes.
 * Binance returns each candle as an array:
 *   [openTime, open, high, low, close, volume, closeTime, ...]
 * We convert it into our own `Candle` type right here.
 */
export async function getCandles(
  symbol: string,
  interval: ChartInterval,
  limit: number,
): Promise<Candle[] | null> {
  "use cache";
  cacheLife("minutes");

  const url = `${BINANCE_REST_URL}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance responded ${res.status}`);

    const rows: [number, string, string, string, string, string, ...unknown[]][] = await res.json();
    return rows.map(([time, open, high, low, close, volume]) => ({
      time,
      open: Number(open),
      high: Number(high),
      low: Number(low),
      close: Number(close),
      volume: Number(volume),
    }));
  } catch (error) {
    console.error(`[market] Failed to load candles for ${symbol}:`, error);
    return null;
  }
}

/**
 * Order book snapshot (best bids and asks) for one symbol.
 * Cached briefly; it's a preview, not a live trading feed.
 */
export async function getOrderBook(symbol: string, depth = 10): Promise<OrderBook | null> {
  "use cache";
  cacheLife("minutes");

  try {
    const res = await fetch(`${BINANCE_REST_URL}/depth?symbol=${symbol}&limit=${depth}`);
    if (!res.ok) throw new Error(`Binance responded ${res.status}`);

    const data: { bids: [string, string][]; asks: [string, string][] } = await res.json();
    const toLevel = ([price, size]: [string, string]) => ({
      price: Number(price),
      size: Number(size),
    });
    return { bids: data.bids.map(toLevel), asks: data.asks.map(toLevel) };
  } catch (error) {
    console.error(`[market] Failed to load order book for ${symbol}:`, error);
    return null;
  }
}

/** 24h statistics (last price, change, high, low, traded value) for one symbol. */
export async function getMarketStats(symbol: string): Promise<MarketStats | null> {
  "use cache";
  cacheLife("minutes");

  try {
    const res = await fetch(`${BINANCE_REST_URL}/ticker/24hr?symbol=${symbol}`);
    if (!res.ok) throw new Error(`Binance responded ${res.status}`);

    const t: {
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
      quoteVolume: string;
    } = await res.json();
    return {
      last: Number(t.lastPrice),
      changePercent24h: Number(t.priceChangePercent),
      high24h: Number(t.highPrice),
      low24h: Number(t.lowPrice),
      quoteVolume24h: Number(t.quoteVolume),
    };
  } catch (error) {
    console.error(`[market] Failed to load 24h stats for ${symbol}:`, error);
    return null;
  }
}
