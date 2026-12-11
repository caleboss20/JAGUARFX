import { describe, expect, it } from "vitest";
import {
  excursions,
  formatDuration,
  plannedRR,
  resultR,
  sessionAt,
  tradeStory,
  type Candle,
  type StoryTrade,
} from "./trade-story";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 2, 9, 0); // 09:00 UTC (London)

/** Buy 1 unit at 100, stop 95 (1R = $5), target 110 (1:2), open for 60 minutes. */
const buy: StoryTrade = {
  side: "buy",
  entry: 100,
  exit: 95,
  stopLoss: 95,
  initialStopLoss: 95,
  takeProfit: 110,
  size: 1,
  pnl: -5,
  openedAt: T0,
  closedAt: T0 + 60 * MIN,
  reason: "stop-loss",
};
const candle = (minute: number, high: number, low: number): Candle => ({
  time: T0 + minute * MIN,
  high,
  low,
});

describe("R maths", () => {
  it("measures results against the ORIGINAL stop", () => {
    expect(resultR(buy)).toBe(-1);
    // Stop moved to entry later: still 1R = $5.
    expect(resultR({ ...buy, stopLoss: 100, pnl: 10, exit: 110 })).toBe(2);
  });
  it("gives the planned reward-to-risk", () => {
    expect(plannedRR(buy)).toBe(2);
    expect(plannedRR({ ...buy, takeProfit: undefined })).toBeUndefined();
  });
});

describe("excursions", () => {
  it("finds the best and worst move while the trade was open (buy)", () => {
    const ex = excursions(buy, [candle(0, 103, 99), candle(30, 106, 97), candle(59, 100, 95)], MIN);
    expect(ex.bestR).toBeCloseTo(1.2); // high 106 = +6 / 5
    expect(ex.worstR).toBeCloseTo(-1);
  });

  it("mirrors for a sell", () => {
    const sell: StoryTrade = {
      ...buy,
      side: "sell",
      stopLoss: 105,
      initialStopLoss: 105,
      takeProfit: 90,
    };
    const ex = excursions(sell, [candle(10, 101, 92)], MIN);
    expect(ex.bestR).toBeCloseTo(1.6); // low 92 = 8 / 5
    expect(ex.worstR).toBeCloseTo(-0.2);
  });

  it("notices when price reached the target after the exit", () => {
    const ex = excursions(buy, [candle(90, 111, 104)], MIN);
    expect(ex.targetHitAfter).toBe(true);
    expect(ex.stopHitAfter).toBe(false);
    expect(ex.bestR).toBe(0); // after the exit doesn't count as "during"
  });
});

describe("tradeStory", () => {
  const none = { bestR: 0.3, worstR: -1, targetHitAfter: false, stopHitAfter: false };

  it("praises a target hit", () => {
    const won = { ...buy, reason: "take-profit" as const, exit: 110, pnl: 10 };
    expect(tradeStory(won, none)[0]).toMatchObject({ tone: "good" });
    expect(tradeStory(won, none)[0].text).toContain("+2.0R");
  });

  it("flags a winner that turned into a loss", () => {
    const [first] = tradeStory(buy, { ...none, bestR: 1.4 });
    expect(first.tone).toBe("warn");
    expect(first.text).toContain("+1.4R");
  });

  it("doesn't tell you to take some profit when you already did (closed in parts)", () => {
    const banked = { ...buy, parts: [{ done: { at: 0 } }] };
    const [first] = tradeStory(banked, { ...none, bestR: 1.4 });
    expect(first.tone).toBe("good");
    expect(first.text).toContain("banked part of it");
  });

  it("flags a stop hit within minutes", () => {
    const quick = { ...buy, closedAt: T0 + 3 * MIN };
    expect(tradeStory(quick, none)[0].text).toContain("3 min");
  });

  it("calls a plain loss normal", () => {
    expect(tradeStory(buy, none)[0].tone).toBe("info");
  });

  it("flags closing early when price then hit the target", () => {
    const early = { ...buy, reason: "manual" as const, exit: 103, pnl: 3 };
    const story = tradeStory(early, { ...none, targetHitAfter: true });
    expect(story[0].tone).toBe("warn");
    expect(story[0].text).toContain("closed early");
  });

  it("warns about a target smaller than the risk", () => {
    const small = { ...buy, takeProfit: 103 };
    expect(tradeStory(small, none).some((i) => i.text.includes("1:0.6"))).toBe(true);
  });
});

describe("helpers", () => {
  it("names the session by UTC hour", () => {
    expect(sessionAt(Date.UTC(2026, 0, 1, 3))).toBe("Asia");
    expect(sessionAt(Date.UTC(2026, 0, 1, 9))).toBe("London");
    expect(sessionAt(Date.UTC(2026, 0, 1, 14))).toBe("London + New York");
    expect(sessionAt(Date.UTC(2026, 0, 1, 18))).toBe("New York");
  });
  it("formats durations", () => {
    expect(formatDuration(41 * MIN)).toBe("41 min");
    expect(formatDuration(125 * MIN)).toBe("2 h 5 min");
    expect(formatDuration(72 * 60 * MIN)).toBe("3 days");
  });
});
