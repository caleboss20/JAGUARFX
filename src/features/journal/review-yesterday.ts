/**
 * "Review yesterday first": on your first visit of a day, the trades from your
 * last trading day that you haven't reviewed yet. "Yesterday" means the last
 * day you traded before today, so a Friday's trades come up on Monday.
 * Pure (review-yesterday.test.ts); the Trade page asks (trade-workspace.tsx),
 * and it's a Strategy setting (plan-rules: reviewYesterday).
 */
import { dayKey } from "./journal-stats";

/** Your last trading day before today and its unreviewed trades, or null when there's nothing to review. */
export function yesterdayToReview(
  closed: { id: string; closedAt: number }[],
  isReviewed: (id: string) => boolean,
  now: number,
): { day: string; ids: string[] } | null {
  const today = dayKey(now);
  const days = [...new Set(closed.map((t) => dayKey(t.closedAt)))].filter((d) => d < today).sort();
  const day = days.at(-1);
  if (!day) return null;
  const ids = closed
    .filter((t) => dayKey(t.closedAt) === day && !isReviewed(t.id))
    .map((t) => t.id);
  return ids.length ? { day, ids } : null;
}
