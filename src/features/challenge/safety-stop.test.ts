/** Your own safety stop in a challenge (safety-stop.ts). */
import { describe, expect, it } from "vitest";
import { firmDay, presetById } from "./rules";
import {
  latchSafety,
  parsePct,
  safetyHoldsFill,
  safetyProblem,
  safetyStatus,
  suggestedSafety,
  type SafetyStop,
} from "./safety-stop";

const ftmo = presetById("ftmo-2")!; // 5% daily, 10% static max
const at = Date.UTC(2026, 11, 17, 12);
const dayKey = firmDay(at, ftmo);
const base = { preset: ftmo, startingBalance: 100_000, dayBase: 100_000, high: 100_000, dayKey };
const stop: SafetyStop = { dailyPct: 4, maxPct: 8, mode: "lock" };

describe("suggestedSafety", () => {
  it("suggests 80% of the firm's limits, rounded down to half a percent", () => {
    expect(suggestedSafety({ dailyLossPct: 5, maxLossPct: 10 })).toEqual({
      dailyPct: 4,
      maxPct: 8,
      mode: "lock",
    });
    expect(suggestedSafety({ dailyLossPct: 3, maxLossPct: 5 })).toMatchObject({
      dailyPct: 2,
      maxPct: 4,
    });
  });
});

describe("parsePct", () => {
  it("reads what a trader types; empty means that stop is off", () => {
    expect(parsePct("4")).toBe(4);
    expect(parsePct(" 3.5 % ")).toBe(3.5);
    expect(parsePct("")).toBeUndefined();
    expect(parsePct("four")).toBeNaN();
    expect(parsePct("-2")).toBeNaN();
  });
});

describe("safetyProblem", () => {
  it("accepts stops below the firm's", () => {
    expect(safetyProblem({ dailyPct: 4, maxPct: 8 }, ftmo)).toBeNull();
    expect(safetyProblem({ dailyPct: 4 }, ftmo)).toBeNull(); // the total stop can be off
  });
  it("refuses a stop at or above the firm's, or not above 0", () => {
    expect(safetyProblem({ dailyPct: 5 }, ftmo)).toMatch(/below the firm's 5%/);
    expect(safetyProblem({ maxPct: 0 }, ftmo)).toMatch(/above 0%/);
    expect(safetyProblem({ dailyPct: Number.NaN }, ftmo)).toMatch(/above 0%/);
  });
});

describe("safetyStatus", () => {
  it("measures like the firm: today's loss from the day base, on equity", () => {
    const s = safetyStatus({ ...base, equity: 97_000 }, stop);
    expect(s.daily).toEqual({ limit: 4000, floor: 96_000, used: 3000, reached: false });
    expect(s.reachedNow).toBeUndefined();
    expect(s.locked).toBe(false);
  });

  it("is reached at the floor, before the firm's 5% (95,000)", () => {
    expect(safetyStatus({ ...base, equity: 96_000 }, stop).reachedNow).toBe("daily");
  });

  it("puts the total stop first, and trails it from the high when the firm's max loss trails", () => {
    expect(safetyStatus({ ...base, dayBase: 93_000, equity: 92_000 }, stop).reachedNow).toBe("max");
    const trailing = {
      ...base,
      preset: { ...ftmo, maxLossType: "trailing" as const },
      high: 104_000,
    };
    expect(safetyStatus({ ...trailing, equity: 104_000 }, stop).max?.floor).toBe(96_000);
  });

  it("locks only in lock mode, while holding", () => {
    const held = { ...stop, hitDay: dayKey };
    expect(safetyStatus({ ...base, equity: 99_000 }, held)).toMatchObject({
      holding: "daily",
      locked: true,
    });
    expect(safetyStatus({ ...base, equity: 99_000 }, { ...held, mode: "warn" }).locked).toBe(false);
    // A new firm day: yesterday's daily stop no longer holds.
    expect(
      safetyStatus({ ...base, equity: 99_000, dayKey: "2099-01-01" }, held).holding,
    ).toBeUndefined();
  });

  it("does nothing without a safety stop", () => {
    expect(safetyStatus({ ...base, equity: 1 }, undefined)).toEqual({ locked: false });
  });
});

describe("latchSafety", () => {
  it("records the day the daily stop was reached, once", () => {
    const status = safetyStatus({ ...base, equity: 95_900 }, stop);
    const latched = latchSafety(stop, status, dayKey, at);
    expect(latched).toEqual({ ...stop, hitDay: dayKey, hitAt: at });
    expect(latchSafety(latched, status, dayKey, at + 1)).toBe(latched);
  });
  it("records the total stop until you change it", () => {
    const status = safetyStatus({ ...base, equity: 91_000, dayBase: 92_000 }, stop);
    expect(latchSafety(stop, status, dayKey, at)).toMatchObject({ hitMax: true });
  });
  it("leaves it alone when nothing is reached", () => {
    expect(latchSafety(stop, safetyStatus({ ...base, equity: 99_000 }, stop), dayKey, at)).toBe(
      stop,
    );
  });
});

describe("safetyHoldsFill (the server, tab closed)", () => {
  it("holds fills for the rest of the firm's day after the daily stop, in lock mode", () => {
    const held = { ...stop, hitDay: dayKey };
    expect(safetyHoldsFill(held, ftmo, at + 60_000)).toBe(true);
    expect(safetyHoldsFill(held, ftmo, at + 2 * 86_400_000)).toBe(false); // a later day
    expect(safetyHoldsFill({ ...held, mode: "warn" }, ftmo, at)).toBe(false);
  });
  it("holds fills after the total stop on any day", () => {
    expect(safetyHoldsFill({ ...stop, hitMax: true }, ftmo, at + 9 * 86_400_000)).toBe(true);
  });
  it("never holds without a stop", () => {
    expect(safetyHoldsFill(undefined, ftmo, at)).toBe(false);
  });
});
