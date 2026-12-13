import { describe, expect, it } from "vitest";
import { FIRST_STEPS, firstStepsDone } from "./first-steps";

const none = { plans: [], trades: [], reviews: {} };

describe("first steps", () => {
  it("are three, in order: plan, trade, review", () => {
    expect(FIRST_STEPS.map((s) => s.id)).toEqual(["plan", "trade", "review"]);
  });

  it("start with nothing done", () => {
    expect(firstStepsDone(none)).toEqual({ plan: false, trade: false, review: false });
  });

  it("tick off from what you actually did", () => {
    const done = firstStepsDone({
      plans: [{ id: "p" }],
      trades: [{ stopLoss: 90 }],
      reviews: { t1: { followedPlan: true } },
    });
    expect(done).toEqual({ plan: true, trade: true, review: true });
  });

  it("a trade needs a stop, and imported history doesn't count", () => {
    expect(firstStepsDone({ ...none, trades: [{ stopLoss: 0 }] }).trade).toBe(false);
    expect(firstStepsDone({ ...none, trades: [{ stopLoss: 90, imported: {} }] }).trade).toBe(false);
    expect(
      firstStepsDone({ ...none, trades: [{ stopLoss: 100, initialStopLoss: 90 }] }).trade,
    ).toBe(true);
  });

  it("an empty review doesn't count, a real answer does", () => {
    const empty = { reasons: [], mistakes: [], note: "  " };
    expect(firstStepsDone({ ...none, reviews: { t: empty } }).review).toBe(false);
    expect(
      firstStepsDone({ ...none, reviews: { t: { ...empty, mistakes: ["None"] } } }).review,
    ).toBe(true);
    expect(firstStepsDone({ ...none, reviews: { t: undefined } }).review).toBe(false);
  });
});
