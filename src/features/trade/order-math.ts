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
import { canPriceInUsd, quoteToUsd, sizeStep } from "@/features/market/symbols";
import { CRYPTO_SPREAD_PCT, DEFAULT_GUARDRAILS, LEVERAGE_OPTIONS } from "./paper-account";

export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop";

/** Paper fees: a typical exchange taker fee, charged on entry and on exit. */
/** Commission per side. 0: Jaguar models a Standard account (cost = spread, see paper-account.ts). */
export const FEE_RATE_PER_SIDE = 0;

/**
 * Stop out, like every regulated broker (ESMA's rule for retail accounts):
 * when MARGIN LEVEL (equity / margin held by open positions) falls below 50%,
 * the biggest losing position is closed. Shared by the live engine and the
 * server's watcher (stop-out-replay.ts), so both use the same line.
 */
export const STOP_OUT_LEVEL = 0.5;

export type TicketInput = {
  /** The market, so USD/CAD profits are converted to dollars (optional for crypto / XXX/USD). */
  symbol?: string;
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
  /** A prop-firm challenge's commission per round lot (dollars); none in Jaguar's own accounts. */
  commissionPerLot?: number;
  /** Or a % of the trade's value per round trip (FTMO gold and crypto); wins over per lot. */
  commissionPct?: number;
  /** A small account sized like a broker's cent account: steps 100 times smaller. */
  centAccount?: boolean;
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
/** "0.01 lots", or "0.0012 lots" on a cent account. */
export function lotsText(size: number, lotUnits = 1) {
  const lots = size / lotUnits;
  const whole = Math.abs(lots * 100 - Math.round(lots * 100)) < 1e-6;
  return `${lots.toFixed(whole ? 2 : 4)} lots`;
}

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
  // Price moves are in the market's quote currency; `usd` turns them into dollars
  // (1 for XXX/USD and crypto; for USD/CAD, Canadian dollars at that price).
  const usd = (price: number) => quoteToUsd(input.symbol, price);
  const stopDistance = Math.abs(entry - stopLoss);
  // Forex and gold: whole micro lots (0.01 lot), like a real broker. Crypto: decimals.
  const lot = sizeStep(input.symbol);
  const step = lot && input.centAccount ? lot / 100 : lot;
  const rawSize = riskAmount / (stopDistance * usd(stopLoss));
  const decimals = step ? 0 : sizeDecimals(entry);
  const size = step ? Math.floor(rawSize / step + 1e-9) * step : floorTo(rawSize, decimals);
  const notional = size * entry * usd(entry);
  const margin = notional / leverage;
  const lossAtStop = size * stopDistance * usd(stopLoss);
  const rewardAtTarget =
    takeProfit !== undefined ? size * Math.abs(takeProfit - entry) * usd(takeProfit) : undefined;
  const riskReward =
    rewardAtTarget !== undefined && lossAtStop > 0 ? rewardAtTarget / lossAtStop : undefined;
  // Round-trip cost: one spread (in at the ask, out at the bid) + any commission.
  const lotUnits = lot ? lot * 100 : 1;
  const estimatedFees =
    notional * ((input.spreadPct ?? CRYPTO_SPREAD_PCT) + FEE_RATE_PER_SIDE * 2) +
    (input.commissionPct !== undefined
      ? (notional * input.commissionPct) / 100
      : (size / lotUnits) * (input.commissionPerLot ?? 0));

  // ---- Guardrails and sanity checks ----
  if (!canPriceInUsd(input.symbol ?? "")) {
    issues.push({
      level: "error",
      message:
        "This pair is priced in another currency and its dollar rate hasn't arrived yet. Give it a moment.",
    });
  } else if (size <= 0) {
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
    const dollars = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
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
        `Risking ${dollars(riskAmount)} with a stop only ${stopPct.toFixed(2)}% away needs a ` +
        `${dollars(notional)} position. At ${leverage}:1 that's ${dollars(margin)} of margin, but you ` +
        `only have ${dollars(freeMargin)} free.`,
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

// ---------------------------------------------------------------------------
// Fills: when a waiting order or a stop / target is hit, and at what price.
// The paper engine uses these on every live price, so they follow real
// broker rules:
//
//   Buy limit   waits for the ASK to drop to your price;   fills at your price or better (lower).
//   Sell limit  waits for the BID to rise to your price;   fills at your price or better (higher).
//   Buy stop    waits for the ASK to rise to your price;   becomes a market order: fills at the ask.
//   Sell stop   waits for the BID to drop to your price;   becomes a market order: fills at the bid.
//
//   Stop loss   long: bid falls to it; short: ask rises to it. Fills at the
//               market, so if price jumped past it you get the worse price
//               (slippage), never a better one than reality.
//   Take profit long: bid rises to it; short: ask falls to it. Fills at the
//               target price (a limit; we never give extra on a jump).
// ---------------------------------------------------------------------------

/** The fill price of a waiting limit / stop order at this quote, or null if not reached yet. */
export function pendingFill(
  o: { side: Side; type: "limit" | "stop"; price: number },
  quote: { bid: number; ask: number },
): number | null {
  const buy = o.side === "buy";
  const market = buy ? quote.ask : quote.bid; // buys fill at the ask, sells at the bid
  if (o.type === "limit") {
    if (buy ? market > o.price : market < o.price) return null;
    return buy ? Math.min(o.price, market) : Math.max(o.price, market); // your price or better
  }
  if (buy ? market < o.price : market > o.price) return null;
  return market; // a triggered stop is a market order
}

/** Does this quote hit an open position's stop loss or take profit? Stop is checked first. */
export function exitFill(
  p: { side: Side; stopLoss: number; takeProfit?: number },
  quote: { bid: number; ask: number },
): { price: number; reason: "stop-loss" | "take-profit" } | null {
  const buy = p.side === "buy";
  const market = buy ? quote.bid : quote.ask; // longs exit at the bid, shorts at the ask
  if (buy ? market <= p.stopLoss : market >= p.stopLoss)
    return {
      price: buy ? Math.min(p.stopLoss, market) : Math.max(p.stopLoss, market),
      reason: "stop-loss",
    };
  if (p.takeProfit !== undefined && (buy ? market >= p.takeProfit : market <= p.takeProfit))
    return { price: p.takeProfit, reason: "take-profit" };
  return null;
}

/** Profit or loss of a position closed at `price` (before fees and swap). */
export function positionPnl(
  p: { side: Side; entry: number; size: number; symbol?: string },
  price: number,
) {
  // In dollars: a USD/CAD profit is in Canadian dollars, converted at the exit price.
  return (price - p.entry) * p.size * (p.side === "buy" ? 1 : -1) * quoteToUsd(p.symbol, price);
}

/**
 * A trade's risk at its original stop, in dollars (1R), at the current rate
 * for a cross pair. Stored on cross-pair trades when they close (app and
 * server), so the journal's R never needs a past rate.
 */
export function riskAtStopUsd(p: {
  symbol: string;
  entry: number;
  stopLoss: number;
  initialStopLoss?: number;
  size: number;
  startSize?: number;
}): number {
  const stop = p.initialStopLoss ?? p.stopLoss;
  return Math.abs(p.entry - stop) * (p.startSize ?? p.size) * quoteToUsd(p.symbol, stop);
}
