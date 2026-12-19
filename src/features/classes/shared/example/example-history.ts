/**
 * Past weeks for the example classes, so the progress page has something to
 * show. Made up, but the same on every visit: the "random" numbers come from a
 * fixed seed. Each student has a story: getting better, slipping, or steady.
 */
import { ORDER_TYPES } from "../rules/trade-rules";
import type { Assignment } from "../rules/class-rules";
import type { StudentTrade, TradeRules } from "../rules/trade-rules";

/** How far back the made-up history goes. */
export const PAST_WEEKS = 10;

const DAY = 86_400_000;
const HOUR = 3_600_000;
const WEEK = 7 * DAY;

/** How often a student keeps the rules and wins, from 0 to 1. */
export type Story = {
  keepsAtFirst: number;
  keepsNow: number;
  wins: number;
  tradesAWeek: number;
};

/** A small, well-known generator (mulberry32): the same seed always gives the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** One assignment a week before `start`, the newest first. */
export const pastAssignments = (
  task: Pick<Assignment, "title" | "symbol" | "trades">,
  rules: TradeRules,
  start: number,
): Assignment[] =>
  Array.from({ length: PAST_WEEKS }, (_, i) => ({
    ...task,
    ...rules,
    id: `past-${i + 1}`,
    questions: [],
    chart: null,
    createdAt: start - (i + 1) * WEEK,
    startsAt: start - (i + 1) * WEEK,
    // Over before the next one starts.
    dueAt: start - i * WEEK - DAY,
  }));

/** One student's trades for the weeks before the current assignment. */
export function pastTrades(
  story: Story,
  seed: number,
  symbol: string,
  strategies: string[],
  /** When the trades of the current week open, at most one a day. */
  opensAt: number[],
): StudentTrade[] {
  const random = seeded(seed);
  const trades: StudentTrade[] = [];
  for (let week = PAST_WEEKS; week >= 1; week--) {
    const progress = (PAST_WEEKS - week) / (PAST_WEEKS - 1);
    const keeps = story.keepsAtFirst + (story.keepsNow - story.keepsAtFirst) * progress;
    for (const opened of opensAt.slice(0, story.tradesAWeek)) {
      const kept = random() < keeps;
      const won = random() < story.wins;
      const riskPct = kept ? 1 : 2;
      // Wins between 1.2 and 2.2 times the risk; a loss costs what was risked.
      const r = won ? Math.round((1.2 + random()) * 10) / 10 : -1;
      const openedAt = opened - week * WEEK;
      trades.push({
        id: `past-${seed}-${trades.length}`,
        symbol,
        side: random() < 0.5 ? "buy" : "sell",
        // By position, not by chance: another roll would change every trade after it.
        orderType: ORDER_TYPES[(seed + trades.length) % ORDER_TYPES.length],
        strategy: strategies[random() < 0.6 ? 0 : 1],
        riskPct,
        reward: 2.2,
        resultPct: riskPct * r,
        openedAt,
        closedAt: openedAt + HOUR,
      });
    }
  }
  return trades;
}
