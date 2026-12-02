/**
 * Server-side market data fetching.
 *
 * `import "server-only"` makes the BUILD FAIL if a Client Component ever
 * imports this file. That protects us later when these functions use
 * secret API keys (broker keys must never reach the browser).
 */
import "server-only";
import { cacheLife } from "next/cache";
import { BINANCE_REST_URL, TICKER_SYMBOLS } from "./symbols";
import type { Quote } from "./types";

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
