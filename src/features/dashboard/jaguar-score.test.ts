import { describe, expect, it } from "vitest";
import type { Capture, Review } from "@/features/journal/journal-store";
import { DEFAULT_RISK } from "@/features/plan/plan-rules";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import {
  checkTrade,
  checkTrades,
  computeScore,
  countBreaks,
  executionOf,
  levelFor,
  planOf,
  NO_PLAN_RISK,
  riskLookup,
  UNLOCK_AT,
  WINDOW,
  type ScoreInput,
} from "./jaguar-score";
import { balanceCurve, keyFigures, periodStart } from "./dashboard-stats";

const H = 3_600_000;
const day = (d: number, h = 10) => new Date(2026, 10, d, h).getTime();

/** A buy risking $5 (entry 100, stop 95, size 1, target 110 = 1:2), opened at `at`. */
function trade(id: string, at: number, pnl: number, over: Partial<ClosedTrade> = {}): ClosedTrade {
  return {
    id,
    symbol: "BTC/USD",
    side: "buy",
    size: 1,
    entry: 100,
    stopLoss: 95,
    initialStopLoss: 95,
    takeProfit: 110,
    openedAt: at,
    closedAt: at + H / 2,
    exit: 100 + pnl,
    pnl,
    fees: 0,
    reason: pnl > 0 ? "take-profit" : "stop-loss",
    ...over,
  };
}

const fullPlan: Capture = {
  at: 0,
  drawings: [],
  plan: { id: "p", name: "P", ticked: 4, total: 4 },
};
const fullReview: Review = {
  followedPlan: true,
  setup: "A",
  execution: "Great",
  reasons: ["Trend"],
  mistakes: ["None"],
  feelingIn: "Calm",
  management: "",
  note: "Good",
};

function input(trades: ClosedTrade[], over: Partial<ScoreInput> = {}): ScoreInput {
  return {
    allTrades: trades,
    to: Infinity,
    startingBalance: 10_000,
    captures: Object.fromEntries(trades.map((t) => [t.id, fullPlan])),
    reviews: Object.fromEntries(trades.map((t) => [t.id, fullReview])),
    riskFor: () => DEFAULT_RISK,
    ...over,
  };
}

describe("checkTrade (guardrails as they stood when the trade opened)", () => {
  it("passes a trade inside every rule", () => {
    expect(checkTrade(trade("a", day(1), 10), [], 10_000, DEFAULT_RISK)).toEqual([]);
  });

  it("flags the 4th trade of a day when the plan allows 3", () => {
    const ts = [0, 1, 2, 3].map((i) => trade(`t${i}`, day(2, 9 + i), 10));
    expect(checkTrade(ts[2], ts, 10_000, DEFAULT_RISK)).toEqual([]);
    expect(checkTrade(ts[3], ts, 10_000, DEFAULT_RISK).map((i) => i.id)).toContain("trades");
  });

  it("flags a trade taken after the daily loss limit (3% of 10,000 = $300)", () => {
    const loss = trade("l", day(3, 9), -300);
    const next = trade("n", day(3, 11), 10);
    expect(checkTrade(next, [loss, next], 10_000, DEFAULT_RISK).map((i) => i.id)).toContain("loss");
  });

  it("flags reward : risk below the plan's minimum", () => {
    const t = trade("r", day(4), 5, { takeProfit: 105 }); // 1:1, plan wants 1:2
    expect(checkTrade(t, [t], 10_000, DEFAULT_RISK).map((i) => i.id)).toContain("rr");
  });

  it("flags risking more than the plan's % per trade", () => {
    const t = trade("big", day(5), 10, { size: 40 }); // $200 = 2%, plan 1%
    expect(checkTrade(t, [t], 10_000, DEFAULT_RISK).map((i) => i.id)).toContain("risk");
  });
});

describe("executionOf / planOf", () => {
  it("halves execution when the stop was moved further away", () => {
    expect(executionOf(trade("w", day(1), -10, { stopLoss: 90 }))).toBe(0.5);
    expect(executionOf(trade("k", day(1), 10))).toBe(1);
  });

  it("marks down a winner closed by hand before half its target", () => {
    expect(executionOf(trade("c", day(1), 2, { reason: "manual" }))).toBeCloseTo(0.7);
  });

  it("blends the checklist with 'did you follow your plan?'", () => {
    const half: Capture = {
      at: 0,
      drawings: [],
      plan: { id: "p", name: "P", ticked: 2, total: 4 },
    };
    expect(planOf(half)).toBe(0.5);
    expect(planOf(half, { ...fullReview, followedPlan: true })).toBeCloseTo(0.7);
    expect(planOf(undefined)).toBe(0);
  });
});

/** n trades, one a day from `start`, alternating -1R / +2R. */
const series = (n: number, start = 0) =>
  Array.from({ length: n }, (_, i) =>
    trade(`t${start + i}`, new Date(2026, 0, 1 + start + i, 10).getTime(), i % 2 ? 10 : -5),
  );

describe("computeScore", () => {
  it(`stays locked below ${UNLOCK_AT} trades`, () => {
    const s = computeScore(input(series(UNLOCK_AT - 1)));
    expect(s.score).toBeUndefined();
    expect(s.trades).toBe(UNLOCK_AT - 1);
  });

  it(`is provisional from ${UNLOCK_AT} to ${WINDOW - 1} trades, steady at ${WINDOW}`, () => {
    expect(computeScore(input(series(UNLOCK_AT))).provisional).toBe(true);
    expect(computeScore(input(series(WINDOW))).provisional).toBe(false);
  });

  it("scores a clean, planned, reviewed, profitable trader near the top", () => {
    const s = computeScore(input(series(WINDOW)));
    expect(s.parts.find((p) => p.id === "discipline")?.points).toBe(30);
    expect(s.parts.find((p) => p.id === "plan")?.points).toBe(25);
    expect(s.score).toBeGreaterThanOrEqual(90);
    expect(s.level?.name).toBe("Apex");
  });

  it(`only looks at the last ${WINDOW} trades: the oldest drop off`, () => {
    // 20 sloppy old trades (no plan, no review), then 100 clean ones.
    const old = series(20);
    const recent = series(WINDOW, 20);
    const all = [...old, ...recent];
    const captures = Object.fromEntries(recent.map((t) => [t.id, fullPlan]));
    const reviews = Object.fromEntries(recent.map((t) => [t.id, fullReview]));
    const s = computeScore(input(all, { captures, reviews }));
    expect(s.trades).toBe(WINDOW);
    expect(s.parts.find((p) => p.id === "plan")?.points).toBe(25);
  });

  it("points at the weakest part", () => {
    const s = computeScore(input(series(UNLOCK_AT), { captures: {} }));
    expect(s.focus?.id).toBe("plan");
  });

  it("counts rule breaks, most frequent first", () => {
    const ts = [0, 1, 2, 3, 4].map((i) => trade(`d${i}`, day(2, 9 + i), 10));
    const breaks = countBreaks(checkTrades(ts, input(ts)));
    expect(breaks[0]).toMatchObject({ id: "trades", count: 2 });
  });

  it("names levels from Cub to Apex", () => {
    expect(levelFor(10).name).toBe("Cub");
    expect(levelFor(45).name).toBe("Prowler");
    expect(levelFor(60).name).toBe("Hunter");
    expect(levelFor(99).name).toBe("Apex");
  });

  it("uses the plan a trade was taken under, else Jaguar's defaults", () => {
    const strict = { ...DEFAULT_RISK, maxTradesPerDay: 1 };
    const look = riskLookup([{ id: "s", risk: strict }]);
    expect(look("s")).toBe(strict);
    expect(look(undefined)).toBe(NO_PLAN_RISK);
    expect(NO_PLAN_RISK.riskPerTradePct).toBe(1);
  });
});

describe("dashboard stats", () => {
  it("starts 'Today' at local midnight and 7D seven days back", () => {
    const now = new Date(2026, 11, 4, 15).getTime();
    expect(periodStart("Today", now)).toBe(new Date(2026, 11, 4).getTime());
    expect(periodStart("7D", now)).toBe(now - 7 * 86_400_000);
    expect(periodStart("All", now)).toBe(0);
  });

  it("works out win rate, avg R and profit factor", () => {
    const k = keyFigures([trade("a", day(1), 10), trade("b", day(2), -5)]);
    expect(k.netPnl).toBe(5);
    expect(k.winRate).toBe(50);
    expect(k.avgR).toBeCloseTo(0.5);
    expect(k.profitFactor).toBe(2);
    // Each test trade is open half an hour.
    expect(k.timeTotal).toBe(H);
    expect(k.timeAvg).toBe(H / 2);
  });

  it("starts the curve at the balance the period began with", () => {
    const ts = [trade("a", day(1), 100), trade("b", day(10), -50)];
    const c = balanceCurve(ts, 1000, day(5), day(20));
    expect(c[0].balance).toBe(1100);
    expect(c.at(-1)?.balance).toBe(1050);
  });
});
