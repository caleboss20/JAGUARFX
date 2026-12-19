/**
 * Candles for the made-up trades of the example class, so a mentor can see what
 * opening a student's trade looks like. The real market did something else at
 * that moment, so real candles would contradict the trade's result.
 *
 * The same trade always gets the same candles, and they always tell its story:
 * the price walks to the entry, then to the exit the result says, never reaching
 * the stop on the way to a win.
 */
import type { VelaBar } from "@/features/charting/bars";
import type { ReplayTrade } from "@/features/journal/replay-trade";
import { resultR, type OpenTrade, type StudentTrade } from "../rules/trade-rules";
import { seeded } from "./example-history";

const MINUTE = 60_000;
/** Enough candles for a short trade to have a shape, and for a long one to fit. */
const INTERVALS = [
  { name: "1m", ms: MINUTE },
  { name: "5m", ms: 5 * MINUTE },
  { name: "1h", ms: 60 * MINUTE },
];
const MOST_CANDLES = 60;
/** Enough that merged into bigger candles there is still a chart. */
const BEFORE = 400;
const AFTER = 30;
/** Where a running made-up trade stands, compared with its stop. */
const RUNNING_R = 0.4;

/** A believable price and stop distance for the markets of the example. */
const PRICES: Record<string, { entry: number; stop: number }> = {
  EUR_USD: { entry: 1.0846, stop: 0.0012 },
  GBP_USD: { entry: 1.2712, stop: 0.0015 },
  BTCUSDT: { entry: 46_000, stop: 320 },
};
const OTHER = { entry: 100, stop: 0.5 };

/** Where the made-up trades of a market are opened. */
export const exampleEntry = (symbol: string) => (PRICES[symbol] ?? OTHER).entry;

/** The same words always give the same number, to start the "random" candles from. */
const seedOf = (text: string) =>
  [...text].reduce((seed, letter) => (Math.imul(seed, 31) + letter.charCodeAt(0)) | 0, 7);

export function exampleReplay(t: StudentTrade | OpenTrade, now: number): ReplayTrade {
  const closedAt = "closedAt" in t ? t.closedAt : null;
  const endsAt = closedAt ?? now;
  const { entry, stop } = PRICES[t.symbol] ?? OTHER;
  const direction = t.side === "buy" ? 1 : -1;
  const at = (r: number) => entry + direction * stop * r;
  const endR = "closedAt" in t ? (resultR(t) ?? t.resultPct) : RUNNING_R;

  const step =
    INTERVALS.find((i) => (endsAt - t.openedAt) / i.ms <= MOST_CANDLES) ?? INTERVALS.at(-1)!;
  const entryBar = Math.floor(t.openedAt / step.ms);
  const exitBar = Math.max(entryBar + 1, Math.floor(endsAt / step.ms));
  const lastBar = closedAt === null ? exitBar : exitBar + AFTER;

  const random = seeded(seedOf(t.id));
  /** Up or down by at most `size`, in R. */
  const wobble = (size: number) => (random() - 0.5) * 2 * size;
  // Worked out backwards from the entry, so the walk before it ends exactly there.
  const before = [0];
  for (let i = 1; i <= BEFORE; i++) before.unshift(before[0] + wobble(0.35) - 0.015);

  const closes = [...before];
  for (let bar = entryBar + 1; bar <= lastBar; bar++) {
    const done = (bar - entryBar) / (exitBar - entryBar);
    // Between entry and exit a straight line with small steps beside it, none at the exit itself.
    if (done < 1) closes.push(endR * done + wobble(0.2) * Math.min(1, 4 * (1 - done)));
    else if (done === 1) closes.push(endR);
    else closes.push(closes.at(-1)! + wobble(0.25));
  }

  const bars = closes.slice(1).map((close, i): VelaBar => {
    const open = closes[i];
    const wick = () => random() * 0.08;
    // In R up is always "winning"; on the chart a sell wins when the price falls.
    const ends = [at(Math.max(open, close) + wick()), at(Math.min(open, close) - wick())];
    return {
      time: (entryBar - BEFORE + 1 + i) * step.ms,
      open: at(open),
      high: Math.max(...ends),
      low: Math.min(...ends),
      close: at(close),
      volume: Math.round(400 + random() * 600),
    };
  });

  return {
    symbol: t.symbol,
    side: t.side,
    openedAt: t.openedAt,
    closedAt,
    entry,
    stop: t.riskPct === null ? null : at(-1),
    target: t.reward === null ? null : at(Math.max(t.reward, endR)),
    exits:
      closedAt === null ? [] : [{ label: "Exit", at: closedAt, price: at(endR), won: endR > 0 }],
    madeUp: { bars, interval: step.name },
  };
}
