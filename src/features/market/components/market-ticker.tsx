/**
 * SERVER Component (no "use client"): runs on the server only.
 *
 * It fetches the initial prices and hands them to the client-side
 * <LiveTicker />. This split is the core App Router pattern:
 *   - Server Components: data fetching, secrets, heavy logic -> zero JS shipped
 *   - Client Components: interactivity (state, effects, events, WebSockets)
 * Push "use client" as far DOWN the tree as possible, so only the small
 * interactive leaf ships JavaScript to the browser.
 */
import { getTickerQuotes } from "../api";
import { LiveTicker } from "./live-ticker";

export async function MarketTicker() {
  const quotes = await getTickerQuotes();

  if (!quotes || quotes.length === 0) {
    return <p className="text-muted px-4 py-3 text-sm">Market data is temporarily unavailable.</p>;
  }

  return <LiveTicker initialQuotes={quotes} />;
}

/** Placeholder with the same height, shown while prices load (prevents layout shift). */
export function MarketTickerSkeleton() {
  return <div className="bg-surface h-11 animate-pulse" aria-label="Loading market prices" />;
}
