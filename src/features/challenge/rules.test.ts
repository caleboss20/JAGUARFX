import { describe, expect, it } from "vitest";
import {
  checkChallenge,
  commissionPerSide,
  firmDay,
  inNewsWindow,
  londonOffsetHours,
  nextReset,
  presetById,
  rollDay,
  tradingDays,
  type ChallengeInput,
} from "./rules";

const legacy2 = presetById("ee-2-legacy")!;
const legacy1 = presetById("ee-1-legacy")!;

const base = (over: Partial<ChallengeInput> = {}): ChallengeInput => ({
  preset: legacy2,
  phase: 1,
  startingBalance: 10_000,
  balance: 10_000,
  equity: 10_000,
  openTrades: 0,
  dayBase: 10_000,
  high: 10_000,
  openTimes: [],
  ...over,
});

describe("the firm's day (ends 22:00 London)", () => {
  it("knows London summer and winter time", () => {
    expect(londonOffsetHours(Date.UTC(2026, 0, 15))).toBe(0);
    expect(londonOffsetHours(Date.UTC(2026, 6, 15))).toBe(1);
  });

  it("a new day starts at 22:00 London in winter (22:00 UTC)", () => {
    expect(firmDay(Date.UTC(2026, 11, 5, 21, 59))).toBe("2026-12-05");
    expect(firmDay(Date.UTC(2026, 11, 5, 22, 0))).toBe("2026-12-06");
  });

  it("in summer it's 21:00 UTC", () => {
    expect(firmDay(Date.UTC(2026, 6, 10, 20, 59))).toBe("2026-07-10");
    expect(firmDay(Date.UTC(2026, 6, 10, 21, 0))).toBe("2026-07-11");
  });

  it("the next reset is the coming 22:00 London", () => {
    expect(nextReset(Date.UTC(2026, 11, 5, 15, 0))).toBe(Date.UTC(2026, 11, 5, 22, 0));
    expect(nextReset(Date.UTC(2026, 11, 5, 23, 0))).toBe(Date.UTC(2026, 11, 6, 22, 0));
    expect(nextReset(Date.UTC(2026, 6, 10, 12, 0))).toBe(Date.UTC(2026, 6, 10, 21, 0));
  });

  it("counts a trading day once, however many trades", () => {
    const t = Date.UTC(2026, 11, 7, 10);
    expect(tradingDays([t, t + 3_600_000, t + 2 * 86_400_000])).toBe(2);
  });
});

describe("2-Step Legacy, $10,000 (daily 5%, max 10% static, target 10%)", () => {
  it("daily floor: start-of-day base minus 5% of the start", () => {
    const c = checkChallenge(base({ dayBase: 10_200, equity: 10_100 }));
    expect(c.dailyFloor).toBe(9_700);
    expect(c.dailyLeft).toBe(400);
  });

  it("open losses count: equity at the floor fails the daily loss", () => {
    const c = checkChallenge(base({ balance: 10_000, equity: 9_500, openTrades: 1 }));
    expect(c.broken?.rule).toBe("daily");
    expect(c.goals.find((g) => g.id === "daily")?.status).toBe("failed");
  });

  it("static max loss never moves, even after profits", () => {
    const c = checkChallenge(
      base({ high: 10_800, balance: 10_800, equity: 10_800, dayBase: 10_800 }),
    );
    expect(c.maxFloor).toBe(9_000);
  });

  it("passes only with the target banked, all closed, and 2 days", () => {
    const days = [Date.UTC(2026, 11, 7, 10), Date.UTC(2026, 11, 8, 10)];
    expect(checkChallenge(base({ balance: 11_000, equity: 11_000, openTimes: days })).passed).toBe(
      true,
    );
    // A trade still open: not yet.
    expect(
      checkChallenge(base({ balance: 11_000, equity: 11_050, openTrades: 1, openTimes: days }))
        .passed,
    ).toBe(false);
    // Only one day: not yet.
    expect(
      checkChallenge(base({ balance: 11_000, equity: 11_000, openTimes: [days[0]] })).passed,
    ).toBe(false);
  });

  it("phase 2 aims at 5%", () => {
    expect(checkChallenge(base({ phase: 2 })).targetBalance).toBe(10_500);
  });

  it("funded: no target, no minimum days, same loss limits", () => {
    const c = checkChallenge(base({ phase: 0 }));
    expect(c.goals.map((g) => g.id)).toEqual(["daily", "max"]);
    expect(c.passed).toBe(false);
  });
});

describe("1-Step Legacy, $10,000 (max loss 6% trailing)", () => {
  it("the floor rises with the highest balance or equity", () => {
    const c = checkChallenge(
      base({ preset: legacy1, high: 10_500, balance: 10_300, equity: 10_300, dayBase: 10_300 }),
    );
    expect(c.maxFloor).toBe(9_900);
  });

  it("falling to the trailing floor fails the max loss", () => {
    const c = checkChallenge(
      base({
        preset: legacy1,
        high: 10_500,
        balance: 9_950,
        equity: 9_900,
        dayBase: 10_200,
        openTrades: 1,
      }),
    );
    expect(c.broken?.rule).toBe("max");
  });
});

describe("rolling the day", () => {
  it("day 1 uses the starting balance", () => {
    expect(rollDay({}, Date.UTC(2026, 11, 7, 10), 10_000, 9_990, 10_000).dayBase).toBe(10_000);
  });
  it("a new day takes the higher of balance or equity", () => {
    const prev = { dayKey: "2026-12-07", dayBase: 10_000, high: 10_000 };
    const r = rollDay(prev, Date.UTC(2026, 11, 8, 10), 10_100, 10_250, 10_000);
    expect(r.dayBase).toBe(10_250);
    expect(r.high).toBe(10_250);
  });
  it("same day keeps its base; the high only goes up", () => {
    const prev = { dayKey: "2026-12-08", dayBase: 10_250, high: 10_400 };
    const r = rollDay(prev, Date.UTC(2026, 11, 8, 15), 10_000, 9_900, 10_000);
    expect(r).toEqual({ dayKey: "2026-12-08", dayBase: 10_250, high: 10_400 });
  });
});

describe("news window", () => {
  it("blocks 2 minutes either side of a big event", () => {
    const at = Date.UTC(2026, 11, 7, 13, 30);
    expect(inNewsWindow([at], at - 90_000, 2)).toBe(true);
    expect(inNewsWindow([at], at + 3 * 60_000, 2)).toBe(false);
    expect(inNewsWindow([at], at, 0)).toBe(false);
  });
});

describe("commission (Equity Edge: $3 per round lot)", () => {
  it("charges half on each side, so a full lot costs $3 in and out", () => {
    expect(commissionPerSide(legacy2, "EUR_USD", 1, 100_000)).toBe(1.5);
    expect(commissionPerSide(legacy2, "BTCUSDT", 0.1, 9_000) * 2).toBeCloseTo(0.3);
  });
  it("Jaguar's own accounts pay none", () => {
    expect(commissionPerSide(undefined, "EUR_USD", 1, 100_000)).toBe(0);
  });
});
