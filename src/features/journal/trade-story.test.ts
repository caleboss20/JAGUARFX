import { describe, expect, it } from "vitest";
import {
  partsRNote,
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

/** Excursions with nothing notable, for the tests below. */
const quiet = { bestR: 0.3, worstR: -1, targetHitAfter: false, stopHitAfter: false };

describe("the truth about a moved target", () => {
  // Your trade: target 110 (+2R) set at entry, moved to 125 when price got close,
  // price reached 110, turned, and the stop (moved to entry) closed it about flat.
  const moved: StoryTrade = {
    ...buy,
    initialTakeProfit: 110,
    takeProfit: 125,
    targetMoves: [{ at: T0 + 20 * MIN, from: 110, to: 125, price: 109 }],
    stopLoss: 100,
    exit: 100,
    pnl: 0.45, // +0.09R
  };

  it("sees that price reached the target you first set", () => {
    const ex = excursions(
      moved,
      [candle(10, 106, 99), candle(25, 111, 104), candle(40, 104, 99)],
      MIN,
    );
    expect(ex.originalTargetReached).toBe(true);
    expect(ex.bestR).toBeCloseTo(2.2);
  });

  it("says it to your face, first, with the money it cost", () => {
    const [first] = tradeStory(moved, { ...quiet, bestR: 2.2, originalTargetReached: true });
    expect(first.tone).toBe("warn");
    expect(first.text).toContain("Price reached your target at 110 (+2.0R)");
    expect(first.text).toContain("you moved it to 125");
    expect(first.text).toContain("you kept +0.1R");
    expect(first.text).toContain("about $9.55 less than your own plan");
    expect(first.text).toContain("hoping, not planning");
  });

  it("says so when moving it paid, without calling it skill", () => {
    const paid = { ...moved, reason: "take-profit" as const, exit: 125, pnl: 25 };
    const [first] = tradeStory(paid, { ...quiet, bestR: 5, originalTargetReached: true });
    expect(first.text).toContain("It paid this time. Once is luck");
  });

  it("a removed target counts as moved", () => {
    const removed = { ...moved, takeProfit: undefined, targetMoves: undefined };
    const [first] = tradeStory(removed, { ...quiet, bestR: 2.2, originalTargetReached: true });
    expect(first.text).toContain("you removed it");
  });
});

describe("profit handed back is called out", () => {
  it("a big move kept small is a warning, even with a part banked", () => {
    const banked = { ...buy, parts: [{ done: { at: 0 } }], exit: 100, pnl: 0.45 };
    const story = tradeStory(banked, { ...quiet, bestR: 4.18 });
    const giveBack = story.find((i) => i.text.includes("you gave back"))!;
    expect(giveBack.tone).toBe("warn");
    expect(giveBack.text).toContain(
      "Price went +4.2R your way and you kept +0.1R: you gave back 4.1R",
    );
  });
});

describe("partsRNote", () => {
  // The founder's BTC trade (17 Dec 2026): 1:1.95 planned, parts taken early, 1.46R made.
  const trade = {
    side: "buy" as const,
    entry: 45_517.67,
    exit: 46_194.7,
    stopLoss: 45_054.47,
    takeProfit: 46_419.76,
    size: 0.20554,
    pnl: 139.16,
    openedAt: 0,
    closedAt: 1,
    reason: "take-profit" as const,
    parts: [{ done: true }],
  };

  it("explains why a trade closed in parts made less than planned", () => {
    expect(partsRNote(trade)).toBe(
      "1.95R was the plan if all of it reached the target. Part of it closed earlier, at a smaller profit, so the whole trade made 1.46R.",
    );
  });

  it("says nothing for a trade with no parts closed, or no target", () => {
    expect(partsRNote({ ...trade, parts: undefined })).toBeNull();
    expect(partsRNote({ ...trade, parts: [{ done: false }] })).toBeNull();
    expect(partsRNote({ ...trade, takeProfit: undefined })).toBeNull();
  });
});
