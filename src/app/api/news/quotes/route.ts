/**
 * GET /api/news/quotes (see features/news/news-sources.ts): watchlist prices
 * for stocks, indices, commodities and forex. Served from the server's cache
 * (about a minute old at most); 503 when no price can be reached.
 */
import { getQuotes } from "@/features/news/news-sources";

export async function GET() {
  const data = await getQuotes();
  if (!data) return Response.json({ error: "Prices unavailable" }, { status: 503 });
  return Response.json(data);
}
