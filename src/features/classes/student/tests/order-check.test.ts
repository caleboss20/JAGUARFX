import { describe, expect, it } from "vitest";
import { ANY_MARKET, type Assignment } from "../../shared/rules/class-rules";
import { exampleClasses } from "../../shared/example/example-class";
import { checkOrder, type PlannedTrade } from "../order-check";
import type { StudentTrade } from "../../shared/rules/trade-rules";

const NOW = Date.UTC(2026, 11, 18, 12);
const DAY = 86_400_000;
const base = exampleClasses(NOW)[0].cls.assignments.find((a) => !a.chart)!;
/** No rules but the ones a test switches on. */
const task = (more: Partial<Assignment> = {}): Assignment => ({
  ...base,
  symbol: ANY_MARKET,
  maxRiskPct: null,
  maxDailyLossPct: null,
  maxTradesPerDay: null,
  needStop: false,
  minReward: null,
  hours: null,
  side: null,
  strict: [],
  timeZone: "UTC",
  ...more,
});
const plan = (more: Partial<PlannedTrade> = {}): PlannedTrade => ({
  symbol: "EUR_USD",
  side: "buy",
  orderType: "market",
  riskPct: 1,
  reward: 2,
  ...more,
});
const closed = (resultPct: number, closedAt = NOW - 1000): StudentTrade => ({
  id: String(Math.random()),
  symbol: "EUR_USD",
  side: "buy",
  strategy: null,
  openedAt: closedAt - 1000,
  closedAt,
  riskPct: 1,
  reward: 2,
  resultPct,
});

describe("an order checked before it is placed", () => {
  it("is fine when it keeps every rule", () => {
    const t = task({ maxRiskPct: 1, minReward: 2, needStop: true, side: "buy" });
    expect(checkOrder(plan(), t, [], 0, NOW)).toEqual({ blocks: [], warns: [] });
  });

  it("stops for a rule that must be followed, and only tells for the others", () => {
    const t = task({ maxRiskPct: 1, side: "sell", strict: ["risk"] });
    expect(checkOrder(plan({ riskPct: 2 }), t, [], 0, NOW)).toEqual({
      blocks: ["risk"],
      warns: ["side"],
    });
  });

  it("says when the market isn't the one asked for", () => {
    const t = task({ symbol: "GBP_USD" });
    expect(checkOrder(plan(), t, [], 0, NOW).warns).toEqual(["market"]);
  });

  it("counts open trades for the day as well as finished ones", () => {
    const t = task({ maxTradesPerDay: 2, strict: ["tooMany"] });
    expect(checkOrder(plan(), t, [closed(1)], 0, NOW).blocks).toEqual([]);
    expect(checkOrder(plan(), t, [closed(1)], 1, NOW).blocks).toEqual(["tooMany"]);
    expect(checkOrder(plan(), t, [closed(1, NOW - DAY)], 1, NOW).blocks).toEqual([]);
  });

  it("stops for the day once the daily loss is used up", () => {
    const t = task({ maxDailyLossPct: 2, strict: ["dayLoss"] });
    expect(checkOrder(plan(), t, [closed(-1.5)], 0, NOW).blocks).toEqual([]);
    expect(checkOrder(plan(), t, [closed(-1), closed(-1)], 0, NOW).blocks).toEqual(["dayLoss"]);
    expect(checkOrder(plan(), t, [closed(-5, NOW - DAY)], 0, NOW).blocks).toEqual([]);
  });

  it("follows the hours at the moment of the order", () => {
    const t = task({ hours: [{ from: "08:00", to: "11:00", zone: "UTC" }], strict: ["hours"] });
    expect(checkOrder(plan(), t, [], 0, NOW).blocks).toEqual(["hours"]);
    expect(checkOrder(plan(), t, [], 0, NOW - 2 * 3_600_000).blocks).toEqual([]);
  });
});

it("stops a market order when the mentor wants limit orders only", () => {
  const t = task({ orderTypes: ["limit"], strict: ["order"] });
  expect(checkOrder(plan(), t, [], 0, NOW).blocks).toEqual(["order"]);
  expect(checkOrder(plan({ orderType: "limit" }), t, [], 0, NOW).blocks).toEqual([]);
});
