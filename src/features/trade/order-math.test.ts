import { describe, expect, it } from "vitest";
import {
  computeTicket,
  positionPnl,
  defaultLevels,
  priceStep,
  sizeDecimals,
  type TicketInput,
} from "./order-math";
import { brokerQuote, exitPrice } from "./paper-account";

/** A valid BTC buy: $10,000 balance, 0.5% risk, stop $500 below, target $1,000 above. */
const base: TicketInput = {
  side: "buy",
  type: "market",
  entry: 60_000,
  stopLoss: 59_500,
  takeProfit: 61_000,
  riskPercent: 0.5,
  balance: 10_000,
  marketPrice: 60_000,
  leverage: 10,
  freeMargin: 10_000,
};
const errors = (input: Partial<TicketInput>) =>
  computeTicket({ ...base, ...input }).issues.filter((i) => i.level === "error");

describe("computeTicket: sizing", () => {
  it("sizes the position so the stop loses exactly the risk", () => {
    const t = computeTicket(base);
    expect(t.ok).toBe(true);
    expect(t.riskAmount).toBe(50); // 0.5% of 10,000
    expect(t.size).toBe(0.1); // $50 / $500 stop distance
    expect(t.lossAtStop).toBeCloseTo(50);
    expect(t.rewardAtTarget).toBeCloseTo(100);
    expect(t.riskReward).toBeCloseTo(2);
  });

  it("computes margin from leverage", () => {
    const t = computeTicket(base);
    expect(t.notional).toBeCloseTo(6_000);
    expect(t.margin).toBeCloseTo(600); // 6,000 / 10
  });

  it("rounds the size DOWN, so rounding never adds risk", () => {
    const t = computeTicket({ ...base, stopLoss: 59_700 }); // 50 / 300 = 0.16666...
    expect(t.size).toBe(0.16666);
    expect(t.lossAtStop).toBeLessThanOrEqual(t.riskAmount);
  });
});

describe("computeTicket: rules and guardrails", () => {
  it("refuses a trade with no stop loss", () => {
    expect(errors({ stopLoss: undefined })[0]?.field).toBe("stopLoss");
  });

  it("wants the stop below a buy and above a sell", () => {
    expect(errors({ stopLoss: 60_500 })[0]?.field).toBe("stopLoss");
    expect(errors({ side: "sell", stopLoss: 59_500, takeProfit: 59_000 })[0]?.field).toBe(
      "stopLoss",
    );
  });

  it("blocks risk above the 1% per-trade guardrail", () => {
    expect(errors({ riskPercent: 2 }).some((i) => i.field === "riskPercent")).toBe(true);
  });

  it("explains and offers fixes when the margin doesn't fit", () => {
    const issue = errors({ freeMargin: 100 }).find((i) => i.fixes?.length);
    expect(issue).toBeDefined();
    expect(issue!.fixes!.some((f) => f.patch.riskPercent)).toBe(true);
  });

  it("warns (but allows) a reward smaller than the risk", () => {
    const t = computeTicket({ ...base, takeProfit: 60_200 });
    expect(t.ok).toBe(true);
    expect(t.issues.some((i) => i.level === "warning" && /R:R/.test(i.message))).toBe(true);
  });
});

describe("helpers", () => {
  it("defaults to a 1% stop and 2% target on the right sides", () => {
    expect(defaultLevels("buy", 100)).toEqual({ stopLoss: 99, takeProfit: 102 });
    expect(defaultLevels("sell", 100)).toEqual({ stopLoss: 101, takeProfit: 98 });
  });

  it("picks size decimals and price steps by price", () => {
    expect(sizeDecimals(60_000)).toBe(5);
    expect(sizeDecimals(0.5)).toBe(0);
    expect(priceStep(60_000)).toBe(10);
  });

  it("quotes a spread around the mid, and closes longs at the bid", () => {
    const q = brokerQuote(10_000);
    expect(q.ask - q.bid).toBeCloseTo(3); // 0.03%
    expect(exitPrice("buy", 10_000)).toBe(q.bid);
    expect(exitPrice("sell", 10_000)).toBe(q.ask);
  });
});

describe("USD/CAD: prices in Canadian dollars, money in US dollars", () => {
  // Buy USD/CAD at 1.40000, stop 50 pips lower, target 100 pips higher, risk $100.
  const usdcad: TicketInput = {
    ...base,
    symbol: "USD_CAD",
    entry: 1.4,
    stopLoss: 1.395,
    takeProfit: 1.41,
    riskPercent: 1,
    marketPrice: 1.4,
    leverage: 50,
  };
  it("sizes so the stop loses the risk in US dollars", () => {
    const t = computeTicket(usdcad);
    // 0.005 CAD per unit at the stop = 0.005 / 1.395 USD per unit.
    // 27,900 units fit; forex trades in micro lots (1,000 units), so 27,000.
    expect(t.size).toBe(27_000);
    expect(t.lossAtStop).toBeCloseTo((27_000 * 0.005) / 1.395, 6);
    expect(t.lossAtStop).toBeLessThanOrEqual(100);
  });
  it("values the position in US dollars (1 unit = $1)", () => {
    const t = computeTicket(usdcad);
    expect(t.notional).toBeCloseTo(t.size, 6);
    expect(t.margin).toBeCloseTo(t.size / 50, 6);
  });
  it("converts profit to dollars at the exit price", () => {
    const p = { side: "buy" as const, entry: 1.4, size: 100_000, symbol: "USD_CAD" };
    // 100 pips on 100,000 USD = 1,000 CAD = 1,000 / 1.41 USD.
    expect(positionPnl(p, 1.41)).toBeCloseTo(1000 / 1.41, 6);
    expect(positionPnl({ ...p, symbol: "EUR_USD" }, 1.41)).toBeCloseTo(1000, 6);
  });
});

describe("USD/JPY: priced in yen, a pip is 0.01", () => {
  // Buy USD/JPY at 150.00, stop 50 pips lower (149.50), risk $100.
  const usdjpy: TicketInput = {
    ...base,
    symbol: "USD_JPY",
    entry: 150,
    stopLoss: 149.5,
    takeProfit: 151,
    riskPercent: 1,
    marketPrice: 150,
    leverage: 50,
  };
  it("sizes so the stop loses the risk in US dollars", () => {
    const t = computeTicket(usdjpy);
    // 0.5 yen per unit at the stop = 0.5 / 149.5 USD; 29,900 units fit, micro lots: 29,000.
    expect(t.size).toBe(29_000);
    expect(t.lossAtStop).toBeLessThanOrEqual(100);
    expect(t.lossAtStop).toBeCloseTo((29_000 * 0.5) / 149.5, 6);
  });
  it("converts profit to dollars at the exit price", () => {
    const p = { side: "buy" as const, entry: 150, size: 100_000, symbol: "USD_JPY" };
    // 100 pips on 100,000 USD = 100,000 yen = 100,000 / 151 USD.
    expect(positionPnl(p, 151)).toBeCloseTo(100_000 / 151, 6);
  });
});
