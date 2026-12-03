/**
 * GET /api/forex/prices
 *
 * The latest price of every forex market, for the browser's live price store
 * (src/features/market/live-store.ts asks every few seconds):
 *
 *   { "prices": [{"s":"EUR_USD","b":1.08185,"a":1.08195,"t":1796318974000}, ...],
 *     "opens":  {"EUR_USD":1.0844, ...} }      today's opening prices, for the % change
 *
 * The answer is cached for 2 seconds at the edge, so however many people are
 * watching, Yahoo only gets a few requests. 502 with a friendly
 * { "error": "Forex prices are taking a short break..." } when nothing loads.
 */
import { connection } from "next/server";
import { FOREX_UNAVAILABLE, getForexPrices } from "@/features/market/yahoo-forex";

export async function GET() {
  await connection(); // always live: never built ahead of time
  try {
    return Response.json(await getForexPrices(), {
      headers: { "Cache-Control": "public, s-maxage=2, stale-while-revalidate=8" },
    });
  } catch (error) {
    console.error("[forex] prices:", error);
    return Response.json(
      { error: FOREX_UNAVAILABLE },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
