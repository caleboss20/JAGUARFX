import { describe, expect, it } from "vitest";
import {
  computeTicket,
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
