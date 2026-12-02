/**
 * SERVER Component: fetches current prices (cached, see getTickerQuotes) and
 * hands them to the browser's live price store, so live components such as
 * the symbol search show real numbers immediately instead of waiting for the
 * first WebSocket message.
 *
 * Renders nothing visible. Wrap it in <Suspense fallback={null}> so it never
 * blocks the page.
 */
import { getTickerQuotes } from "../api";
import { SeedQuotes } from "./seed-quotes";

export async function LiveQuotesSeed() {
  const quotes = await getTickerQuotes();
  return quotes ? <SeedQuotes quotes={quotes} /> : null;
}
