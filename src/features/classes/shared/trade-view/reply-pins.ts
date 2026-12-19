/**
 * The replies a mentor pinned to a spot on the chart: their numbers, and which timeframe shows a
 * spot the open one can't. No screen here.
 */
import type { Spot } from "@/features/charting/chart-pins";
import { BARS_AFTER } from "@/features/journal/replay-timeframes";
import { intervalSpec } from "@/features/market/symbols";
import type { Reply } from "../server/talk";

/** Candles loaded before the entry: room to scroll back and see what led to the trade. */
export const BARS_BEFORE = 300;

export type PinnedReply = Reply & { spot: Spot; number: number };

/** In the order they were written; a reply without a spot has no number. */
export const pinnedReplies = (replies: Reply[]): PinnedReply[] =>
  replies
    .filter((r): r is Reply & { spot: Spot } => r.spot !== null)
    .map((r, i) => ({ ...r, number: i + 1 }));

/** Timeframes the chart may switch to by itself, smallest first. */
const CHOICES = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];

/**
 * The smallest timeframe, from the one that is open, whose candles reach the spot. A mentor
 * can pin the start of a trend on the daily chart, days before the 5 minute candles begin.
 */
export function timeframeFor(
  { at }: Spot,
  trade: { openedAt: number; closedAt: number | null },
  open: string,
): string {
  const openMs = intervalSpec(open)?.ms ?? 0;
  const reaches = (ms: number) =>
    at >= trade.openedAt - ms * BARS_BEFORE &&
    (trade.closedAt === null || at <= trade.closedAt + ms * BARS_AFTER);
  // Months (0) reach everything there is.
  if (openMs === 0 || reaches(openMs)) return open;
  const bigger = CHOICES.filter((c) => intervalSpec(c)!.ms > openMs);
  return bigger.find((c) => reaches(intervalSpec(c)!.ms)) ?? bigger.at(-1) ?? open;
}
