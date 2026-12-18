/**
 * Closed candles for the minute watcher's alert jobs (server-hunt.ts and
 * indicator-alerts/server-indicator-alerts.ts): which charts may be asked
 * for, which have a candle that just closed, and the candles themselves.
 *
 * SECURITY: what to fetch comes from people's own saved rows, so callers only
 * pass markets on Jaguar's own list (chartAllowed); no other address is asked.
 */
import "server-only";
import { getForexCandles } from "@/features/market/forex-feed";
import {
  BINANCE_REST_URL,
  bucketStart,
  intervalSpec,
  isForex,
  marketInfo,
} from "@/features/market/symbols";
import type { Bar } from "./hunt";
import { closedBarsFrom, watchable } from "./hunt-scan";

/**
 * A chart is looked at when its candle closed this recently. The watcher runs
 * every minute, so a candle is seen once or twice; each job's own "already
 * sent" list stops a second alert.
 */
const JUST_CLOSED_MS = 2 * 60_000;
/** Give up on a slow price provider after this long. */
const PRICE_TIMEOUT_MS = 8_000;

/** The latest closed candles of a chart: Binance for crypto, our forex feed for forex. */
export async function latestBars(
  symbol: string,
  interval: string,
  limit: number,
  now: number,
): Promise<Bar[]> {
  const spec = intervalSpec(interval);
  if (!spec) return [];
  const rows: (string | number)[][] = isForex(symbol)
    ? await getForexCandles(symbol, spec.api, { limit })
    : await fetch(
        `${BINANCE_REST_URL}/klines?${new URLSearchParams({
          symbol,
          interval: spec.api,
          limit: String(limit),
        })}`,
        { cache: "no-store", signal: AbortSignal.timeout(PRICE_TIMEOUT_MS) },
      ).then((r) => {
        if (!r.ok) throw new Error(`Binance ${r.status}`);
        return r.json();
      });
  return closedBarsFrom(rows, spec.ms, now);
}

/** Only markets on Jaguar's own list, on timeframes Hunt watches: nothing else is fetched. */
export const chartAllowed = (symbol: string, interval: string) =>
  !!marketInfo(symbol) && watchable(interval);

/** Did this chart's candle close within the last JUST_CLOSED_MS? */
export function justClosed(interval: string, now: number): boolean {
  const ms = intervalSpec(interval)?.ms;
  return !!ms && now - bucketStart(now, ms) < JUST_CLOSED_MS;
}
