/**
 * The example mentor's corrected version of the example student's last losing trade, so both sides
 * of a corrected chart can be tried. They sold after the fall was over; the mentor waits for the
 * price to turn and buys. What it makes is worked out from the made-up candles, not written here.
 */
import type { Drawing } from "@/features/trade/drawings-store";
import type { Fix, FixRow } from "../fixes/fix";
import type { Student } from "../rules/class-rules";
import type { StudentTrade } from "../rules/trade-rules";
import { exampleEntry } from "./example-replay";

const HOUR = 3_600_000;
const MINUTE = 60_000;
/** The corrected levels, as a part of the price above or below where the student got in. */
const [BUY_AT, STOP_AT, TARGET_AT] = [0.00025, -0.0007, 0.0021];

/** The trade it is about: their newest one, when that lost as a sell. */
const tradeOf = (students: Student[]): StudentTrade | undefined =>
  students
    .flatMap((s) => [...s.trades].sort((a, b) => b.closedAt - a.closedAt).slice(0, 1))
    .find((t) => t.side === "sell" && t.resultPct < 0);

export type ExampleFix = { fix: Fix; row: FixRow; drawings: Drawing[] };

export function exampleFix(students: Student[]): ExampleFix | null {
  const trade = tradeOf(students);
  if (!trade) return null;
  const price = exampleEntry(trade.symbol);
  const at = (part: number) => Number((price * (1 + part)).toFixed(5));
  const point = (ago: number, part: number) => ({
    time: (trade.openedAt - ago) / 1000,
    price: at(part),
  });
  const words = "The fall was over before you sold. Let the price turn first, then go with it.";
  const madeAt = trade.closedAt + HOUR;
  const fix: Fix = {
    id: `example-fix-${trade.id}`,
    trade: trade.id,
    words,
    madeAt,
    side: "buy",
    entry: at(BUY_AT),
    stop: at(STOP_AT),
    target: at(TARGET_AT),
    chart: {
      symbol: trade.symbol,
      interval: "5m",
      until: trade.openedAt,
      drawings: [
        {
          id: "turn",
          type: "zone",
          a: point(45 * MINUTE, -0.0006),
          b: point(-30 * MINUTE, 0.0001),
        },
      ],
    },
    notes: [
      {
        at: trade.openedAt - 5 * MINUTE,
        price: at(-0.0005),
        words: "No new low here. The sellers are tired.",
      },
      {
        at: trade.openedAt + 25 * MINUTE,
        price: at(BUY_AT + 0.0002),
        words: "Buy once the price closes above the last candles.",
      },
    ],
  };
  return {
    fix,
    row: {
      id: fix.id,
      trade: trade.id,
      symbol: trade.symbol,
      words,
      everyone: false,
      madeAt,
      seenAt: null,
      answer: null,
      reach: { sentTo: 1, seenBy: 0, questions: 0 },
    },
    // What the student had drawn: the trend line they trusted for too long.
    drawings: [
      { id: "fall", type: "trend", a: point(4 * HOUR, 0.0085), b: point(20 * MINUTE, 0.0006) },
    ],
  };
}
