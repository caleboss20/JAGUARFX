/**
 * The paper account every Jaguar trader starts with, and its default guardrails.
 *
 * One source of truth: the homepage copy ("$10,000 virtual account",
 * "Daily loss $0 / $250", "Trades 0 / 5") and the Trade page read the same
 * numbers. Per-user settings replace these once accounts exist.
 */
export const PAPER_ACCOUNT = {
  startingBalance: 10_000,
  currency: "USD",
} as const;

export const DEFAULT_GUARDRAILS = {
  /** Max loss allowed in one day before trading locks until tomorrow. */
  maxDailyLoss: 250,
  /** Max number of trades per day. */
  maxTradesPerDay: 5,
  /** Max % of the balance risked on a single trade. */
  maxRiskPerTradePercent: 1,
} as const;
