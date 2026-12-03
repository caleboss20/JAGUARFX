/**
 * Where a chart's candle HISTORY comes from, for any market (browser side).
 *
 *   Crypto -> Binance's public REST API, straight from the browser (no key):
 *             https://data-api.binance.vision/api/v3/klines
 *   Forex  -> OUR server route /api/forex/candles, which asks Yahoo Finance
 *             (gold: Binance's PAXG; see src/features/market/yahoo-forex.ts).
 *
 * Both answer with the same rows, [openTime ms, open, high, low, close, volume],
 * so charts don't care which market they show.
 */
import { BINANCE_REST_URL, isForex } from "./symbols";

export function klinesUrl(
  symbol: string,
  interval: string,
  opts: { limit: number; startTime?: number; endTime?: number },
): string {
  const q = new URLSearchParams({ symbol, interval, limit: String(opts.limit) });
  if (opts.startTime !== undefined) q.set("startTime", String(Math.floor(opts.startTime)));
  if (opts.endTime !== undefined) q.set("endTime", String(Math.floor(opts.endTime)));
  return isForex(symbol) ? `/api/forex/candles?${q}` : `${BINANCE_REST_URL}/klines?${q}`;
}

/**
 * Fetch candle rows; throws an Error whose message is safe to show the trader
 * (e.g. "Forex prices are taking a short break...") when our forex route says why.
 */
export async function fetchKlines<Row>(url: string, signal?: AbortSignal): Promise<Row[]> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    const reason = await res
      .json()
      .then((b: { error?: string }) => b.error)
      .catch(() => undefined);
    throw new Error(reason ?? `Prices responded ${res.status}`);
  }
  return (await res.json()) as Row[];
}
