/**
 * The paper account every Jaguar trader starts with, and its default guardrails.
 *
 * One source of truth: the homepage copy ("$10,000 virtual account",
 * "Daily loss $0 / $250", "Trades 0 / 5") and the Trade page read the same
 * numbers. Per-user settings replace these once accounts exist.
 */
import { isForex, marketInfo } from "@/features/market/symbols";

export const PAPER_ACCOUNT = {
  /** Default starting balance; traders can pick another (STARTING_BALANCE_OPTIONS). */
  startingBalance: 10_000,
  currency: "USD",
} as const;

/** Starting balances a trader can choose for a new paper account. Start as small as a real first deposit. */
export const STARTING_BALANCE_OPTIONS = [10, 50, 100, 1_000, 10_000, 100_000, 1_000_000] as const;

export const DEFAULT_GUARDRAILS = {
  /**
   * Max loss allowed in one day, as a % of the STARTING balance, before trading
   * locks until tomorrow. 2.5% = $250 on $10,000, $2.50 on $100 (scales with the account).
   */
  dailyLossPercent: 2.5,
  /** Max number of trades per day. */
  maxTradesPerDay: 5,
  /** Max % of the balance risked on a single trade. */
  maxRiskPerTradePercent: 1,
} as const;

/** The daily loss limit in $ for an account that started with `startingBalance`. */
export function maxDailyLoss(startingBalance: number) {
  return (startingBalance * DEFAULT_GUARDRAILS.dailyLossPercent) / 100;
}

/**
 * Leverage, matching TradingView's paper trading defaults: crypto 10:1
 * (forex will be 50:1 when forex markets arrive). Adjustable per trader.
 *
 * Leverage does NOT change how much a trade can lose: size still comes from
 * the stop (risk $ / stop distance). It only changes the MARGIN, the part of
 * the balance set aside to hold the position (position value / leverage).
 */
export const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20] as const;
/** Forex brokers allow more leverage (prices move less): 50:1 by default, up to 100:1. */
export const FOREX_LEVERAGE_OPTIONS = [1, 10, 30, 50, 100] as const;
export const DEFAULT_LEVERAGE = { crypto: 10, forex: 50 } as const;

/** The leverage choices for a market. */
export function leverageOptions(symbol: string): readonly number[] {
  return isForex(symbol) ? FOREX_LEVERAGE_OPTIONS : LEVERAGE_OPTIONS;
}

/**
 * Trading costs, modelled on a broker "Standard" account (e.g. Exness Standard):
 * NO commission; the cost is the SPREAD built into the prices. You buy at the
 * ask (a bit above the market) and sell / close at the bid (a bit below), so
 * every round trip costs about one spread. Crypto spread: 0.03% of the price
 * (about $18 on BTC). A "Raw" account (tiny spread + ~$3.50 per lot per side
 * commission) could be added later.
 */
export const CRYPTO_SPREAD_PCT = 0.0003;

/**
 * The spread (ask minus bid) for a market at this price. Crypto: a % of the
 * price. Forex: a fixed number of pips per pair, like a Standard account
 * (EUR/USD 1.0 pip = 0.00010; see FOREX_SYMBOLS in market/symbols.ts).
 */
export function spreadFor(mid: number, symbol?: string) {
  const m = symbol ? marketInfo(symbol) : undefined;
  if (m?.kind === "forex" && m.pip && m.spreadPips) return m.pip * m.spreadPips;
  return mid * CRYPTO_SPREAD_PCT;
}

/** Broker-style quote around a mid price: bid below, ask above, one spread apart. */
export function brokerQuote(mid: number, symbol?: string) {
  const half = spreadFor(mid, symbol) / 2;
  return { bid: mid - half, ask: mid + half };
}

/** The price an open position would close at: longs sell at the bid, shorts buy at the ask. */
export function exitPrice(side: "buy" | "sell", mid: number, symbol?: string) {
  const q = brokerQuote(mid, symbol);
  return side === "buy" ? q.bid : q.ask;
}

/**
 * Swap (overnight / rollover fee), like a real broker: charged once per night
 * at the daily rollover (00:00 UTC) on every position still open. Crypto swap
 * is a cost on both longs and shorts: 0.04% of the position value per night
 * (about 14.6% a year; $2/night on a $5,000 BTC position). Crypto trades every
 * day, so there's no "triple swap" weekday (forex will have one).
 */
export const CRYPTO_SWAP_PCT_PER_NIGHT = 0.0004;
/**
 * Forex swap is much smaller: about 0.006% of the position value per night
 * (roughly $7 a night on one lot of EUR/USD). Real swaps depend on the two
 * countries' interest rates and can even be paid TO you; we keep one simple
 * cost for now. (Wednesday's "triple swap" is not modelled yet.)
 */
export const FOREX_SWAP_PCT_PER_NIGHT = 0.00006;
export const DAY_MS = 86_400_000;

/** Swap rate per night for a market (a fraction of the position value). */
export function swapRate(symbol?: string) {
  return symbol && isForex(symbol) ? FOREX_SWAP_PCT_PER_NIGHT : CRYPTO_SWAP_PCT_PER_NIGHT;
}

/** Swap for one night on a position of this value (negative = a charge). */
export function swapPerNight(positionValue: number, symbol?: string) {
  return -positionValue * swapRate(symbol);
}

/** How many rollovers (00:00 UTC) happened between two moments. */
export function rolloversBetween(from: number, to: number) {
  return Math.max(0, Math.floor(to / DAY_MS) - Math.floor(from / DAY_MS));
}
