/**
 * "Parts or the full target?", browser side: fetches the candles from each
 * trade's entry to up to 3 days after it closed, and runs partsVsFull()
 * (parts-vs-full.ts) on them. Results are cached for the visit once a trade
 * is settled (past prices don't change).
 */
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { toBar } from "@/features/charting/bars";
import type { Candle } from "@/features/journal/trade-story";
import type { MirrorTrade } from "./mirror";
import { partsVsFull, type PartsVsFull } from "./parts-vs-full";

const DAY = 86_400_000;
/** How long after the close we keep watching for the target or the first stop. */
const WATCH_AFTER_CLOSE = 3 * DAY;
/** Candles one request may return. */
const LIMIT = 1000;
/** The finest candle size that covers the whole window in one request. */
const STEPS = [
  { ms: 60_000, api: "1m" },
  { ms: 5 * 60_000, api: "5m" },
  { ms: 15 * 60_000, api: "15m" },
  { ms: 60 * 60_000, api: "1h" },
  { ms: 4 * 60 * 60_000, api: "4h" },
] as const;

async function candlesFromEntry(t: MirrorTrade, now: number, signal?: AbortSignal) {
  const end = Math.min(now, t.closedAt + WATCH_AFTER_CLOSE);
  const step = STEPS.find((s) => (end - t.openedAt) / s.ms <= LIMIT);
  if (!step) return null; // open for months: too long to check in one go
  const first = Math.floor(t.openedAt / step.ms) * step.ms;
  const rows = await fetchKlines<unknown[]>(
    klinesUrl(t.symbol, step.api, { limit: LIMIT, startTime: first, endTime: end }),
    signal,
  );
  // Outside data: broken candles are left out (toBar), never guessed.
  const candles = rows.flatMap((r): Candle[] => {
    const bar = toBar(r);
    return bar ? [{ time: bar.time, high: bar.high, low: bar.low }] : [];
  });
  return { candles };
}

const cache = new Map<string, PartsVsFull | null>();

/** partsVsFull() for each trade, one at a time (settled results cached; errors counted). */
export async function partsVsFullMany(
  trades: MirrorTrade[],
  now: number,
  signal?: AbortSignal,
): Promise<{ results: PartsVsFull[]; failed: number }> {
  const results: PartsVsFull[] = [];
  let failed = 0;
  for (const t of trades) {
    if (signal?.aborted) break;
    const settled = now - t.closedAt > WATCH_AFTER_CLOSE;
    const hit = settled ? cache.get(t.id) : undefined;
    if (hit !== undefined) {
      if (hit) results.push(hit);
      continue;
    }
    try {
      const got = await candlesFromEntry(t, now, signal);
      const r = got ? partsVsFull(t, got.candles) : null;
      // An undecided result can still change: only cache settled, decided ones.
      if (settled && r?.outcome !== "open") cache.set(t.id, r);
      if (r) results.push(r);
    } catch {
      if (signal?.aborted) break;
      failed++;
    }
  }
  return { results, failed };
}
