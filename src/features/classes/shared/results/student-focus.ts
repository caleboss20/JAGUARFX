/**
 * One student up close: what changed since they started, whether the rules pay
 * for them, and the mistakes to talk about. Works on the trades performance.ts
 * already judged, and has no screen of its own; see components/student-focus.tsx.
 */
import type { JudgedTrade } from "./performance";
import { resultR, type Break } from "../rules/trade-rules";

/** How many trades, and how many of them kept every rule. */
export type Share = { trades: number; kept: number };
/** One kind of broken rule, counted over all their trades. */
export type Mistake = {
  id: Break;
  times: number;
  /** How many of those are in the later half of their trades. */
  lately: number;
};

/** What the mentor's talk with one student can start from. */
export type Focus = {
  /** Their first and later half; null with too few trades to say anything. */
  halves: { before: Share; after: Share } | null;
  /** The average result in R with every rule kept, and with one broken. Null when there is too little of either. */
  pays: { kept: number; broken: number } | null;
  /** Most frequent first. */
  mistakes: Mistake[];
};

/** Fewer trades than this say more about luck than about the student. */
export const TRADES_TO_COMPARE = 10;
/** Each side of "kept against broken" needs at least this many, or one lucky trade decides it. */
const TRADES_EACH_SIDE = 5;

const isKept = ({ trade }: JudgedTrade) => trade.breaks.length === 0;
const shareOf = (part: JudgedTrade[]): Share => ({
  trades: part.length,
  kept: part.filter(isKept).length,
});

/** Null when fewer than TRADES_EACH_SIDE have a stop loss to measure by. */
function averageR(part: JudgedTrade[]): number | null {
  const results = part.map(({ trade }) => resultR(trade)).filter((r) => r !== null);
  if (results.length < TRADES_EACH_SIDE) return null;
  return results.reduce((total, r) => total + r, 0) / results.length;
}

/** `oldestFirst` is one student's trades. */
export function focusOn(oldestFirst: JudgedTrade[]): Focus {
  const middle = Math.floor(oldestFirst.length / 2);
  const mistakes = new Map<Break, Mistake>();
  oldestFirst.forEach(({ trade }, i) => {
    for (const id of trade.breaks) {
      const m = mistakes.get(id) ?? { id, times: 0, lately: 0 };
      m.times += 1;
      if (i >= middle) m.lately += 1;
      mistakes.set(id, m);
    }
  });
  const kept = averageR(oldestFirst.filter(isKept));
  const broken = averageR(oldestFirst.filter((j) => !isKept(j)));
  return {
    halves:
      oldestFirst.length < TRADES_TO_COMPARE
        ? null
        : {
            before: shareOf(oldestFirst.slice(0, middle)),
            after: shareOf(oldestFirst.slice(middle)),
          },
    pays: kept === null || broken === null ? null : { kept, broken },
    mistakes: [...mistakes.values()].sort((x, y) => y.times - x.times),
  };
}
