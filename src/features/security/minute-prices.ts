/**
 * Real prices for single minutes, for the referee (trade-referee.ts): was the
 * market really there when this trade says it opened and closed? Used by
 * /api/verify (on request) and server-trade-checks.ts (every minute).
 *
 * SECURITY: a trade is outside data (its owner can edit it). Callers pass only
 * markets on Jaguar's own list, so no other address is ever asked.
 */
import "server-only";
import { getForexCandles } from "@/features/market/forex-feed";
import { BINANCE_REST_URL, isForex } from "@/features/market/symbols";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { exitLegs, type MinuteRange, type TradeMinutes } from "./trade-referee";

const MIN = 60_000;
/** Give up on a slow price provider after this long. */
const PRICE_TIMEOUT_MS = 8_000;

/** The real high and low of the minute holding `at`, or undefined when no prices are kept that far back. */
export async function minuteRange(symbol: string, at: number): Promise<MinuteRange | undefined> {
  const start = Math.floor(at / MIN) * MIN;
  try {
    const rows: (string | number)[][] = isForex(symbol)
      ? await getForexCandles(symbol, "1m", { limit: 2, from: start, to: start + MIN })
      : await fetch(
          `${BINANCE_REST_URL}/klines?${new URLSearchParams({
            symbol,
            interval: "1m",
            limit: "1",
            startTime: String(start),
          })}`,
          { cache: "no-store", signal: AbortSignal.timeout(PRICE_TIMEOUT_MS) },
        ).then((r) => (r.ok ? r.json() : []));
    const row = Array.isArray(rows) ? rows.find((r) => Number(r[0]) === start) : undefined;
    if (!row) return undefined;
    const high = Number(row[2]);
    const low = Number(row[3]);
    return Number.isFinite(high) && Number.isFinite(low) ? { high, low } : undefined;
  } catch {
    return undefined;
  }
}

/** The prices of a trade's entry minute and each exit's minute. */
export async function minutesOf(t: ClosedTrade): Promise<TradeMinutes> {
  const [entry, ...exits] = await Promise.all([
    minuteRange(t.symbol, t.openedAt),
    ...(exitLegs(t) ?? []).map((l) => minuteRange(t.symbol, l.at)),
  ]);
  return { entry, exits };
}
