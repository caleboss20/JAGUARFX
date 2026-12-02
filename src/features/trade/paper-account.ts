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

/**
 * Leverage, matching TradingView's paper trading defaults: crypto 10:1
 * (forex will be 50:1 when forex markets arrive). Adjustable per trader.
 *
 * Leverage does NOT change how much a trade can lose: size still comes from
 * the stop (risk $ / stop distance). It only changes the MARGIN, the part of
 * the balance set aside to hold the position (position value / leverage).
 */
export const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20] as const;
export const DEFAULT_LEVERAGE = { crypto: 10 } as const;

/**
 * Trading costs, modelled on a broker "Standard" account (e.g. Exness Standard):
 * NO commission; the cost is the SPREAD built into the prices. You buy at the
 * ask (a bit above the market) and sell / close at the bid (a bit below), so
 * every round trip costs about one spread. Crypto spread: 0.03% of the price
 * (about $18 on BTC). A "Raw" account (tiny spread + ~$3.50 per lot per side
 * commission) could be added later.
 */
export const CRYPTO_SPREAD_PCT = 0.0003;

/** Broker-style quote around a mid price: bid below, ask above, one spread apart. */
export function brokerQuote(mid: number) {
  const half = (mid * CRYPTO_SPREAD_PCT) / 2;
  return { bid: mid - half, ask: mid + half };
}

/** The price an open position would close at: longs sell at the bid, shorts buy at the ask. */
export function exitPrice(side: "buy" | "sell", mid: number) {
  const q = brokerQuote(mid);
  return side === "buy" ? q.bid : q.ask;
}
