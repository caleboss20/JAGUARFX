/**
 * A prop-firm challenge inside a backtest (like FX Replay's prop-firm
 * simulator): practise passing a firm's evaluation on past candles, with the
 * firm's own rules from challenge/rules.ts, checked by the same functions the
 * live challenge uses (checkChallenge, rollDay). Nothing here is new maths.
 *
 * After each revealed candle the backtest calls challengeAfterBar():
 *   - balance = starting balance + every closed trade
 *   - equity  = balance + open trades valued at the candle's WORST price for
 *     them (the low for a buy, the high for a sell). We can't see inside a
 *     candle, so we assume the worst moment, as a firm's live equity would
 *     have shown it. The day's high-water mark uses the close.
 *   - the firm's day (its own reset time) rolls with the candle's time.
 * The first broken rule fails the challenge at that candle; reaching the
 * target with nothing open and enough trading days passes it. Then the result
 * is frozen, like a firm locking the account. Pure and tested.
 */
import {
  checkChallenge,
  rollDay,
  type ChallengeCheck,
  type ChallengePreset,
} from "@/features/challenge/rules";
import { pnlOf, type Bar, type BtOpen, type BtTrade } from "./backtest-engine";

export type BtChallengeResult = {
  status: "passed" | "failed";
  /** Candle time (UNIX seconds) it was decided on. */
  at: number;
  rule?: "daily" | "max";
};

export type BtChallenge = {
  /** A preset id from challenge/rules.ts. */
  presetId: string;
  /** 1 or 2: the evaluation phase being practised. */
  phase: 1 | 2;
  /** The firm's day and high-water mark, carried from candle to candle. */
  day?: { dayKey: string; dayBase: number; high: number };
  result?: BtChallengeResult;
  /** You chose to carry on without the rules after the result (kept for the record). */
  free?: boolean;
};

/** Is the challenge over, with orders closed like a locked account? */
export const challengeLocked = (c?: BtChallenge) => !!c?.result && !c.free;

/** Saved data can hold anything: keep only a challenge we can read. */
export function readChallenge(x: unknown): BtChallenge | undefined {
  const c = x as BtChallenge | null;
  if (!c || typeof c.presetId !== "string" || (c.phase !== 1 && c.phase !== 2)) return undefined;
  const d = c.day;
  const dayOk =
    !!d && typeof d.dayKey === "string" && Number.isFinite(d.dayBase) && Number.isFinite(d.high);
  const r = c.result;
  const resultOk = !!r && (r.status === "passed" || r.status === "failed") && Number.isFinite(r.at);
  return {
    presetId: c.presetId,
    phase: c.phase,
    day: dayOk ? d : undefined,
    result: resultOk ? r : undefined,
    free: c.free === true,
  };
}

/** Open trades valued at this candle's worst price for each (low for a buy, high for a sell). */
function openAt(symbol: string, open: BtOpen[], price: (t: BtOpen) => number): number {
  return open.reduce((sum, t) => sum + pnlOf(symbol, t, price(t)), 0);
}

export function challengeAfterBar(
  challenge: BtChallenge,
  preset: ChallengePreset,
  o: {
    symbol: string;
    startingBalance: number;
    bar: Bar;
    open: BtOpen[];
    trades: BtTrade[];
    /** Half the candle's spread when costs are on: open trades close at the bid or ask. */
    half?: number;
  },
): { challenge: BtChallenge; check: ChallengeCheck } {
  const { symbol, startingBalance, bar, open, trades } = o;
  const half = o.half ?? 0;
  const out = (t: BtOpen, mid: number) => mid - (t.side === "buy" ? half : -half);
  const balance = startingBalance + trades.reduce((s, t) => s + t.pnl, 0);
  const worst =
    balance + openAt(symbol, open, (t) => out(t, t.side === "buy" ? bar.low : bar.high));
  const atClose = balance + openAt(symbol, open, (t) => out(t, bar.close));
  const day = rollDay(
    challenge.day ?? {},
    bar.time * 1000,
    balance,
    atClose,
    startingBalance,
    preset,
  );
  const check = checkChallenge({
    preset,
    phase: challenge.phase,
    startingBalance,
    balance,
    equity: worst,
    openTrades: open.length,
    dayBase: day.dayBase,
    high: day.high,
    openTimes: [...trades, ...open].map((t) => t.openedAt * 1000),
    closed: trades.map((t) => ({ closedAt: t.closedAt * 1000, pnl: t.pnl })),
  });
  if (challenge.result) return { challenge, check };
  const result: BtChallengeResult | undefined = check.broken
    ? { status: "failed", at: bar.time, rule: check.broken.rule }
    : check.passed
      ? { status: "passed", at: bar.time }
      : undefined;
  return { challenge: { ...challenge, day, result }, check };
}

/** The result in plain words, like the firm's email. */
export function challengeResultLine(r: BtChallengeResult, preset: ChallengePreset): string {
  if (r.status === "passed")
    return `You passed: profit target reached, within ${preset.firmName}'s loss limits.`;
  return r.rule === "daily"
    ? `Failed: the daily loss limit (${preset.dailyLossPct}% of the starting balance) was reached.`
    : `Failed: the max loss limit (${preset.maxLossPct}% of the starting balance) was reached.`;
}
