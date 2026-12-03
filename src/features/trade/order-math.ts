/**
 * Order ticket maths: position sizing, risk/reward, fees and pre-trade checks.
 *
 * Pure functions (no React, no I/O), so the order panel, the chart lines and,
 * later, the paper-trading engine all compute exactly the same numbers.
 *
 * The core idea (from EdgeFlo / prop-firm practice): you don't choose the size,
 * you choose how much you're willing to LOSE. Size follows from the stop:
 *
 *     risk $  = balance × risk %
 *     size    = risk $ ÷ |entry − stop loss|
 *     reward $ = size × |take profit − entry|
 *     R:R     = reward $ ÷ risk $
 */
import { priceDecimals } from "@/lib/format";
import { CRYPTO_SPREAD_PCT, DEFAULT_GUARDRAILS, LEVERAGE_OPTIONS } from "./paper-account";

export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop";

/** Paper fees: a typical exchange taker fee, charged on entry and on exit. */
/** Commission per side. 0: Jaguar models a Standard account (cost = spread, see paper-account.ts). */
export const FEE_RATE_PER_SIDE = 0;

export type TicketInput = {
  side: Side;
  type: OrderType;
  /** Fill price: the live ask/bid for market orders, the typed price otherwise. */
  entry: number | undefined;
  stopLoss: number | undefined;
  takeProfit: number | undefined;
  riskPercent: number | undefined;
  balance: number;
  /** Live market price, to check limit/stop entries are on the right side. */
  marketPrice: number | undefined;
  /** e.g. 10 for 10:1. Margin = position value / leverage. */
  leverage: number;
  /** Balance not already set aside as margin for open positions / pending orders. */
  freeMargin: number;
  /** Most % of the balance one trade may risk (your active plan's rule). Default: the safe guardrail. */
  maxRiskPercent?: number;
  /** The market's spread as a fraction of the price (default: crypto's). */
  spreadPct?: number;
  /** Leverage choices for this market, to suggest a fix (default: crypto's). */
  leverageOptions?: readonly number[];
};

export type TicketField = "entryPrice" | "stopLoss" | "takeProfit" | "riskPercent";

/** A one-click fix offered with an issue: new values for some ticket fields. */
export type TicketFix = {
  label: string;
  patch: Partial<Record<TicketField | "leverage", string>>;
};

/** A problem with the ticket. `field` puts it right under that input (inline error). */
export type TicketIssue = {
  level: "error" | "warning";
  message: string;
  field?: TicketField;
  fixes?: TicketFix[];
};

export type Ticket = {
  riskAmount: number;
  /** Units of the asset (e.g. 0.0125 BTC), rounded DOWN to a tradable step. */
  size: number;
  sizeDecimals: number;
  /** Position value at entry (size × entry). */
  notional: number;
  /** Part of the balance set aside to hold it: notional / leverage. */
  margin: number;
  /** Actual loss at the stop after rounding the size (≤ riskAmount). */
  lossAtStop: number;
  rewardAtTarget: number | undefined;
  riskReward: number | undefined;
  estimatedFees: number;
  issues: TicketIssue[];
  /** True when there are no errors: the order may be placed. */
  ok: boolean;
};

/** Decimals for the position size, so a BTC size isn't "0.012345678". */
export function sizeDecimals(price: number): number {
  if (price >= 1000) return 5;
  if (price >= 10) return 3;
  if (price >= 1) return 2;
  return 0;
}

/** A sensible +/- step for a price field: about 0.1% of the price, rounded to a power of 10. */
export function priceStep(price: number): number {
  return 10 ** Math.floor(Math.log10(price * 0.001));
}

/**
 * Default stop / target when a ticket opens: stop 1% away, target 2% away (1:2).
 * With the default 0.5% risk this sizes the position at about half the
 * balance; a tighter default stop would push it past the no-leverage limit.
 */
export function defaultLevels(side: Side, entry: number) {
  const dir = side === "buy" ? 1 : -1;
  return { stopLoss: entry * (1 - dir * 0.01), takeProfit: entry * (1 + dir * 0.02) };
}

const floorTo = (value: number, decimals: number) =>
  Math.floor(value * 10 ** decimals) / 10 ** decimals;

export function computeTicket(input: TicketInput): Ticket {
  const { side, type, entry, stopLoss, takeProfit, riskPercent, balance, marketPrice } = input;
  const { leverage, freeMargin } = input;
  const issues: TicketIssue[] = [];
  // Risk in $ only needs the balance and risk %, so it shows even while other fields are wrong.
  const riskAmount =
    riskPercent !== undefined && riskPercent > 0 ? (balance * riskPercent) / 100 : 0;
  const empty: Ticket = {
    riskAmount,
    size: 0,
    sizeDecimals: 0,
    notional: 0,
    margin: 0,
    lossAtStop: 0,
    rewardAtTarget: undefined,
    riskReward: undefined,
    estimatedFees: 0,
    issues,
    ok: false,
  };
  const isBuy = side === "buy";

  // ---- Inputs that must exist ----
  if (entry === undefined || !(entry > 0)) {
    issues.push({
      level: "error",
      message: type === "market" ? "Waiting for a live price…" : "Enter an entry price.",
      field: type === "market" ? undefined : "entryPrice",
    });
    return empty;
  }
  if (stopLoss === undefined || !(stopLoss > 0)) {
    // Jaguar rule: no stop, no trade.
    issues.push({
      level: "error",
      message: "Every Jaguar trade needs a stop loss.",
      field: "stopLoss",
    });
    return empty;
  }
  if (riskPercent === undefined || !(riskPercent > 0)) {
    issues.push({
      level: "error",
      message: "Set how much of your balance to risk.",
      field: "riskPercent",
    });
    return empty;
  }

  // ---- Levels on the correct side of the entry ----
  if (isBuy ? stopLoss >= entry : stopLoss <= entry) {
    issues.push({
      level: "error",
      message: `Must be ${isBuy ? "below" : "above"} the entry for a ${side}.`,
      field: "stopLoss",
    });
    return empty;
  }
  if (takeProfit !== undefined && (isBuy ? takeProfit <= entry : takeProfit >= entry)) {
    issues.push({
      level: "error",
      message: `Must be ${isBuy ? "above" : "below"} the entry for a ${side}.`,
      field: "takeProfit",
    });
  }

  // Limit buys rest BELOW the market, stop buys ABOVE it (mirrored for sells).
  if (type !== "market" && marketPrice !== undefined) {
    const below = entry < marketPrice;
    const wantBelow = (type === "limit") === isBuy;
    if (below !== wantBelow) {
      issues.push({
        level: "warning",
        message: `A ${type} ${side} usually sits ${wantBelow ? "below" : "above"} the market; this would fill straight away.`,
        field: "entryPrice",
      });
    }
  }

  // ---- Sizing ----
  const stopDistance = Math.abs(entry - stopLoss);
  const decimals = sizeDecimals(entry);
  const size = floorTo(riskAmount / stopDistance, decimals);
  const notional = size * entry;
  const margin = notional / leverage;
  const lossAtStop = size * stopDistance;
  const rewardAtTarget = takeProfit !== undefined ? size * Math.abs(takeProfit - entry) : undefined;
  const riskReward =
    rewardAtTarget !== undefined && lossAtStop > 0 ? rewardAtTarget / lossAtStop : undefined;
  // Round-trip cost: one spread (in at the ask, out at the bid) + any commission.
  const estimatedFees = notional * ((input.spreadPct ?? CRYPTO_SPREAD_PCT) + FEE_RATE_PER_SIDE * 2);

  // ---- Guardrails and sanity checks ----
  if (size <= 0) {
    issues.push({
      level: "error",
      message: "Your stop is too wide for this risk: the size rounds to zero.",
    });
  }
  const maxRisk = input.maxRiskPercent ?? DEFAULT_GUARDRAILS.maxRiskPerTradePercent;
  if (riskPercent > maxRisk) {
    issues.push({
      level: "error",
      message: `Above your ${maxRisk}% max risk per trade.`,
      field: "riskPercent",
    });
  }
  if (margin > freeMargin) {
    // The margin this position needs doesn't fit in the free margin.
    // Fixes: lower the risk, widen the stop, or (if allowed) use more leverage.
    const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
    const stopPct = (stopDistance / entry) * 100;
    const room = freeMargin * leverage; // biggest position value that fits
    const maxRisk = Math.floor(((room * stopDistance) / entry / balance) * 100 * 100) / 100;
    const minDistance = (riskAmount * entry) / Math.max(room, 1); // tightest stop that fits
    const dp = priceDecimals(entry);
    const widened = isBuy
      ? Math.floor((entry - minDistance) * 10 ** dp) / 10 ** dp
      : Math.ceil((entry + minDistance) * 10 ** dp) / 10 ** dp;
    const needed = (input.leverageOptions ?? LEVERAGE_OPTIONS).find(
      (l) => l > leverage && notional / l <= freeMargin,
    );
    issues.push({
      level: "error",
      message:
        `Risking ${usd(riskAmount)} with a stop only ${stopPct.toFixed(2)}% away needs a ` +
        `${usd(notional)} position. At ${leverage}:1 that's ${usd(margin)} of margin, but you ` +
        `only have ${usd(freeMargin)} free.`,
      fixes: [
        ...(needed
          ? [{ label: `Use ${needed}:1 leverage`, patch: { leverage: String(needed) } }]
          : []),
        ...(maxRisk > 0
          ? [{ label: `Lower risk to ${maxRisk}%`, patch: { riskPercent: String(maxRisk) } }]
          : []),
        { label: `Move stop to ${widened.toFixed(dp)}`, patch: { stopLoss: widened.toFixed(dp) } },
      ],
    });
  }
  if (riskReward !== undefined && riskReward < 1) {
    issues.push({
      level: "warning",
      message: "You're risking more than you could make (R:R below 1:1).",
    });
  }
  // Tight stops + big (leveraged) positions: fees can eat the whole trade.
  if (size > 0 && estimatedFees > lossAtStop * 0.5) {
    const pct = Math.round((estimatedFees / lossAtStop) * 100);
    issues.push({
      level: "warning",
      message:
        `Trading costs (about $${estimatedFees.toFixed(2)}) are ${pct}% of your $${lossAtStop.toFixed(2)} risk. ` +
        `A stop this tight makes the position big, and the spread grows with it. ` +
        `A wider stop means a smaller position and lower costs.`,
    });
  }
  if (takeProfit === undefined) {
    issues.push({ level: "warning", message: "No take profit set: you'll need to exit by hand." });
  }

  return {
    riskAmount,
    size,
    sizeDecimals: decimals,
    notional,
    lossAtStop,
    rewardAtTarget,
    riskReward,
    estimatedFees,
    margin,
    issues,
    ok: !issues.some((i) => i.level === "error"),
  };
}
