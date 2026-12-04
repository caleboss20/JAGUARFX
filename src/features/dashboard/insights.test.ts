import { describe, expect, it } from "vitest";
import type { Capture, Review } from "@/features/journal/journal-store";
import { DEFAULT_RISK } from "@/features/plan/plan-rules";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import type { TradeCheck } from "./jaguar-score";
import {
  attention,
  patterns,
  plainLabel,
  ruleStreak,
  scoreTrend,
  type AttentionInput,
} from "./insights";

const DAY = 86_400_000;
const base = new Date(2026, 10, 2, 10).getTime();

/** Buy risking $5 (1R = $5): pnl 10 = +2R, -5 = -1R. */
function trade(i: number, pnl: number, at = base + i * DAY): ClosedTrade {
  return {
    id: `t${i}`,
    symbol: "BTC/USD",
    side: "buy",
    size: 1,
    entry: 100,
    stopLoss: 95,
    initialStopLoss: 95,
    takeProfit: 110,
    openedAt: at,
    closedAt: at + 60_000,
    exit: 100 + pnl,
    pnl,
    fees: 0,
    reason: pnl > 0 ? "take-profit" : "stop-loss",
  };
}

const review = (over: Partial<Review>): Review => ({
  reasons: [],
  mistakes: [],
  management: "",
  note: "",
  ...over,
});

describe("patterns", () => {
  it("says nothing with too few trades", () => {
    const ts = [0, 1, 2].map((i) => trade(i, 10));
    expect(patterns(ts, {})).toEqual([]);
  });

  it("compares calm and nervous trades, without emoji", () => {
    const ts = Array.from({ length: 10 }, (_, i) => trade(i, i < 5 ? 10 : -5));
    const reviews = Object.fromEntries(
      ts.map((t, i) => [t.id, review({ feelingIn: i < 5 ? "😌 Calm" : "😬 Nervous" })]),
    );
    const f = patterns(ts, reviews).find((x) => x.id === "feeling");
    expect(f?.title).toBe("Calm beats Nervous");
    expect(f?.text).toContain("100%");
    expect(f?.tone).toBe("warn");
    expect(f?.tradeIds).toHaveLength(5);
  });

  it("shows the gap between following and breaking the plan", () => {
    const ts = Array.from({ length: 10 }, (_, i) => trade(i, i % 2 ? 10 : -5));
    const reviews = Object.fromEntries(
      ts.map((t, i) => [t.id, review({ followedPlan: i % 2 === 1 })]),
    );
    const f = patterns(ts, reviews).find((x) => x.id === "plan");
    expect(f?.text).toContain("+2.0R");
    expect(f?.text).toContain("−1.0R");
  });

  it("finds the most common mistake and its cost", () => {
    const ts = Array.from({ length: 4 }, (_, i) => trade(i, -5));
    const reviews = Object.fromEntries(
      ts.map((t) => [t.id, review({ mistakes: ["Moved my stop"] })]),
    );
    const f = patterns(ts, reviews).find((x) => x.id === "mistake");
    expect(f?.title).toBe("Most common mistake: Moved my stop");
    expect(f?.text).toContain("−$20");
  });

  it("compares full and partial checklists", () => {
    const ts = Array.from({ length: 10 }, (_, i) => trade(i, i < 5 ? 10 : -5));
    const plan = (ticked: number): Capture => ({
      at: 0,
      drawings: [],
      plan: { id: "p", name: "P", ticked, total: 4 },
    });
    const captures = Object.fromEntries(ts.map((t, i) => [t.id, plan(i < 5 ? 4 : 2)]));
    expect(patterns(ts, {}, captures).some((x) => x.id === "checklist")).toBe(true);
  });

  it("strips emoji from labels", () => {
    expect(plainLabel("🤑 Greedy")).toBe("Greedy");
    expect(plainLabel("Calm")).toBe("Calm");
  });
});

describe("ruleStreak", () => {
  const check = (i: number, broken = false): TradeCheck => ({
    trade: trade(i, 10),
    issues: broken ? [{ id: "risk", text: "x" } as TradeCheck["issues"][number]] : [],
  });

  it("counts clean trading days back from the latest", () => {
    expect(ruleStreak([check(0), check(1, true), check(2), check(3), check(4)])).toEqual({
      current: 3,
      best: 3,
    });
  });

  it("one bad trade spoils its whole day", () => {
    const sameDay = { ...check(5, true), trade: trade(9, 10, base + 4 * DAY + 3_600_000) };
    expect(ruleStreak([check(3), check(4), sameDay]).current).toBe(0);
  });

  it("keeps the best run", () => {
    expect(ruleStreak([check(0), check(1), check(2), check(3, true), check(4)])).toEqual({
      current: 1,
      best: 3,
    });
  });
});

describe("scoreTrend", () => {
  const input = (ts: ClosedTrade[]) => ({
    allTrades: ts,
    startingBalance: 10_000,
    captures: {},
    reviews: {},
    riskFor: () => DEFAULT_RISK,
  });

  it("is empty while the score is locked", () => {
    const ts = Array.from({ length: 20 }, (_, i) => trade(i, 10));
    expect(scoreTrend(input(ts), base + 30 * DAY).points).toEqual([]);
  });

  it("has a point per trade from the 30th, and the change since a week ago", () => {
    const ts = Array.from({ length: 40 }, (_, i) => trade(i, i % 2 ? 10 : -5));
    const t = scoreTrend(input(ts), base + 40 * DAY);
    expect(t.points).toHaveLength(11);
    expect(t.since).toBe("week");
    expect(t.change).toBeTypeOf("number");
  });

  it("falls back to 'since it unlocked' when a week ago was still locked", () => {
    const ts = Array.from({ length: 32 }, (_, i) => trade(i, 10, base + i * 3_600_000));
    const t = scoreTrend(input(ts), base + 2 * DAY);
    expect(t.since).toBe("unlock");
    expect(t.points).toHaveLength(3);
  });
});

describe("attention", () => {
  const calm: AttentionInput = {
    toReview: 0,
    tradesToday: 0,
    maxTrades: 3,
    lossUsed: 0,
    lossLimit: 300,
    hasPlan: true,
    planHasHours: true,
    openWithoutTarget: 0,
    boxesLeft: 0,
  };

  it("is empty when all is well", () => {
    expect(attention(calm)).toEqual([]);
  });

  it("puts the loss limit first", () => {
    const items = attention({ ...calm, lossUsed: 300, toReview: 4 });
    expect(items[0].id).toBe("loss-hit");
    expect(items.map((i) => i.id)).toContain("review");
  });

  it("warns near the limits and nudges to pick a plan", () => {
    const ids = attention({ ...calm, lossUsed: 240, tradesToday: 2, hasPlan: false }).map(
      (i) => i.id,
    );
    expect(ids).toEqual(["loss-near", "trades-near", "no-plan"]);
  });
});
