/**
 * "This is 3× the size of the trade you just lost": the warning in the order
 * ticket when you size up right after a loss.
 *
 * Raising the size to win a loss straight back is one of the most common ways
 * an account (or a prop-firm challenge) is blown in one afternoon. So when
 * your last closed trade lost, not long ago, and the order you're about to
 * place risks much more than that trade did, the ticket says so in plain
 * numbers and offers your last size back in one click. It never blocks:
 * advice only, and "Got it" hides it.
 *
 * "Size" is compared as money at risk (entry to stop), so a trade on another
 * market or with a wider stop compares fairly. A last trade with no stop
 * counts by what it actually lost.
 *
 * Pure: tested in size-after-loss.test.ts; shown by order-panel.tsx.
 */
import { riskUsd, type StoryTrade } from "@/features/journal/trade-story";

/** Warn from twice the last trade's risk: small changes in size are normal. */
export const SIZE_UP_RATIO = 2;
/**
 * How long after a loss the warning applies. The urge to win it back is
 * strongest in the first hours; a bigger trade the next day is a choice.
 */
export const AFTER_LOSS_WINDOW_MS = 2 * 60 * 60_000;

type Closed = StoryTrade & { closedAt: number; pnl: number };

export type SizeUpWarning = {
  /** How many times the last trade's risk this order risks (one decimal, for the words). */
  times: number;
  /** The same, unrounded (for the fix). */
  ratio: number;
  /** Minutes since the losing trade closed. */
  minutesAgo: number;
  /** What the last trade risked (or lost, when it had no stop), in dollars. */
  lastRiskUsd: number;
  /** What it lost, in dollars (positive). */
  lostUsd: number;
};

/** The warning for this order, or null when it doesn't apply. */
export function sizeUpAfterLoss(
  closed: Closed[],
  next: { now: number; riskUsd: number },
): SizeUpWarning | null {
  if (closed.length === 0 || !(next.riskUsd > 0)) return null;
  const last = closed.reduce((a, b) => (b.closedAt > a.closedAt ? b : a));
  if (!(last.pnl < 0)) return null;
  const since = next.now - last.closedAt;
  if (since < 0 || since > AFTER_LOSS_WINDOW_MS) return null;
  const risked = riskUsd(last);
  const lastRiskUsd = risked > 0 ? risked : Math.abs(last.pnl);
  if (!(lastRiskUsd > 0)) return null;
  const ratio = next.riskUsd / lastRiskUsd;
  if (ratio < SIZE_UP_RATIO) return null;
  return {
    times: Math.round(ratio * 10) / 10,
    ratio,
    minutesAgo: Math.max(1, Math.round(since / 60_000)),
    lastRiskUsd,
    lostUsd: Math.abs(last.pnl),
  };
}

/** "3×" or "2.5×": whole numbers without a decimal. */
export const timesText = (times: number) =>
  `${Number.isInteger(times) ? times : times.toFixed(1)}×`;

/**
 * The risk % that brings this order back to the last trade's risk, rounded
 * down to two decimals (never a hair above it). Undefined when it can't be
 * worked out.
 */
export function riskPercentBack(currentPct: number, w: Pick<SizeUpWarning, "ratio">) {
  if (!(currentPct > 0) || !(w.ratio > 0)) return undefined;
  const pct = Math.floor((currentPct / w.ratio) * 100) / 100;
  return pct > 0 ? pct : undefined;
}
