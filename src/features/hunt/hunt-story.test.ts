/** The story behind a Hunt match: then, now, the plan, the checks. */
import { describe, expect, it } from "vitest";
import type { HuntSetup } from "./hunt";
import { durationText, huntStory } from "./hunt-story";

const MIN = 60_000;
const bar = (i: number, c: number, wiggle = 0.2) => ({
  t: i * 15 * MIN,
  o: c,
  h: c + wiggle,
  l: c - wiggle,
  c,
});
// A sweep of the low at 99, then a climb of 0.5 a candle.
const bars = [
  bar(0, 100),
  bar(1, 100),
  { t: 2 * 15 * MIN, o: 100, h: 100.2, l: 98.8, c: 100 },
  ...Array.from({ length: 30 }, (_, i) => bar(3 + i, 100 + (i + 1) * 0.5)),
];
const setup: HuntSetup = {
  id: "s",
  name: "Sweep of the low, long",
  symbol: "BTCUSDT",
  interval: "15m",
  time: bars[2].t,
  direction: "long",
  trigger: "sweep-low",
  level: 99,
  bars,
  at: 2,
  movePct: 6,
  source: "chart",
  createdAt: 0,
};
const match = {
  entry: 200,
  stop: 198,
  target: 206,
  score: 84,
  level: 199.1,
  time: 0,
  higher: { label: "4h", trend: "up" as const },
};

describe("the story behind a match", () => {
  const story = huntStory({ setup, match, riskUsd: 100, minRR: 2 });

  it("explains what the sweep means and how last time unfolded", () => {
    expect(story.then[0]).toContain("dipped below the recent low at 99.00");
    expect(story.then[0]).toContain("trapped");
    expect(story.then.join(" ")).toMatch(
      /went up as far as 1:\d+(\.\d)? with your stop, after the spread/,
    );
    expect(story.then.join(" ")).toContain("covered the risk (1:1)");
  });

  it("says what is happening now, with the bigger trend", () => {
    expect(story.now[0]).toContain("again");
    expect(story.now).toContain("The last 30 candles look 84% like your moment.");
    expect(story.now.join(" ")).toContain("4h chart is trending up, the same way");
  });

  it("gives the plan in prices and dollars", () => {
    expect(story.plan[0]).toBe("Buy near 200.00.");
    expect(story.plan[2]).toBe("Target 206.00, 3× the risk.");
    expect(story.plan[3]).toBe(
      "On your usual risk: lose about $100.00 at the stop, make about $300.00 at the target.",
    );
  });

  it("checks honestly: a new setup has no record to lean on", () => {
    expect(
      story.checks.some((c) => c.state === "unknown" && c.text.includes("No past results")),
    ).toBe(true);
    expect(story.summary).toContain("Not a guarantee");
  });

  it("warns when the bigger trend is against it", () => {
    const s = huntStory({
      setup,
      match: { ...match, higher: { label: "4h", trend: "down" } },
      riskUsd: 0,
      minRR: 2,
    });
    expect(s.checks[0]).toEqual({ state: "careful", text: "The 4h trend is against this trade." });
    expect(s.plan).toHaveLength(3); // no dollar line without a risk amount
  });

  it("uses a proven record once there is enough of it", () => {
    const s = huntStory({ setup, match, record: { wins: 9, losses: 1 }, riskUsd: 100, minRR: 2 });
    expect(s.checks.some((c) => c.text.startsWith("Won 9 of 10 times"))).toBe(true);
  });
});

describe("durations in words", () => {
  it("minutes, hours, days", () => {
    expect(durationText(12, "1m")).toBe("about 12 minutes");
    expect(durationText(8, "15m")).toBe("about 2 hours");
    expect(durationText(30, "4h")).toBe("about 5 days");
  });
});

describe("the plan follows your stop setting", () => {
  it("recomputes the stop from the candles Hunt saw, and names it", () => {
    const seen = Array.from({ length: 12 }, (_, i) => ({ t: i, o: 200, h: 201, l: 199, c: 200 }));
    const fixed = { rule: "fixed" as const, pips: 15, pct: 0.5 };
    const s = huntStory({
      setup,
      match: { ...match, bars: seen },
      riskUsd: 0,
      minRR: 2,
      stop: fixed,
    });
    expect(s.plan[1]).toBe("Stop at 199.00, a fixed 0.5% away.");
  });
});
