/**
 * "What if you'd left it alone?", browser side: fetches the candles after
 * each trade you closed by hand and runs leftAlone() (mistakes.ts) on them.
 * Used by the Mirror page and by the patience check before you close a
 * winner early. Results are cached for the visit (past prices don't change).
 */
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import type { Candle } from "@/features/journal/trade-story";
import type { MirrorTrade } from "./mirror";
import { leftAlone, type LeftAlone } from "./mistakes";

const DAY = 86_400_000;
const BAR = 15 * 60_000;
type Row = [number, string, string, string, string, string];

/** Up to 3 days of 15-minute candles after the trade closed (not the candle it closed in). */
export async function candlesAfter(t: MirrorTrade, now: number, signal?: AbortSignal) {
  const end = Math.min(now, t.closedAt + 3 * DAY);
  const first = Math.floor(t.closedAt / BAR) * BAR;
  const rows = await fetchKlines<Row>(
    klinesUrl(t.symbol, "15m", { limit: 300, startTime: first, endTime: end }),
    signal,
  );
  // The candle the trade closed in may have touched a level BEFORE the close:
  // we can't see inside it, so it's skipped.
  return rows
    .filter((r) => r[0] >= first + BAR)
    .map((r): Candle => ({ time: r[0], high: +r[2], low: +r[3] }));
}

const cache = new Map<string, LeftAlone | null>();

/** leftAlone() for each trade, newest first, one at a time (cached; errors skipped). */
export async function leftAloneMany(
  trades: MirrorTrade[],
  now: number,
  signal?: AbortSignal,
): Promise<{ results: LeftAlone[]; failed: number }> {
  const results: LeftAlone[] = [];
  let failed = 0;
  for (const t of trades) {
    if (signal?.aborted) break;
    // Still within 3 days of closing: the answer can change, so don't cache it.
    const settled = now - t.closedAt > 3 * DAY;
    const hit = settled ? cache.get(t.id) : undefined;
    if (hit !== undefined) {
      if (hit) results.push(hit);
      continue;
    }
    try {
      const r = leftAlone(t, await candlesAfter(t, now, signal));
      if (settled) cache.set(t.id, r);
      if (r) results.push(r);
    } catch {
      if (signal?.aborted) break;
      failed++;
    }
  }
  return { results, failed };
}
