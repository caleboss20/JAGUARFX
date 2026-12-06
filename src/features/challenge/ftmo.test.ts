/**
 * FTMO's rules, checked against the worked examples on FTMO's own pages
 * (ftmo.com/en/trading-objectives, 5 Dec 2026) on a $100,000 account.
 */
import { describe, expect, it } from "vitest";
import { findBreach } from "./replay";
import {
  checkChallenge,
  commissionPerSide,
  consistency,
  firmDay,
  leverageFor,
  nextReset,
  presetById,
  rollDay,
  type ChallengeInput,
} from "./rules";

const two = presetById("ftmo-2")!;
const one = presetById("ftmo-1")!;
const HOUR = 3_600_000;

const input = (over: Partial<ChallengeInput>): ChallengeInput => ({
  preset: two,
  phase: 1,
  startingBalance: 100_000,
  balance: 100_000,
  equity: 100_000,
  openTrades: 0,
  dayBase: 100_000,
  high: 100_000,
  openTimes: [],
  ...over,
});

describe("FTMO's day: 00:00 to 23:59:59 Prague time", () => {
  it("winter: Prague is UTC+1, so the day turns at 23:00 UTC", () => {
    expect(firmDay(Date.UTC(2026, 11, 7, 22, 59), two)).toBe("2026-12-07");
    expect(firmDay(Date.UTC(2026, 11, 7, 23, 0), two)).toBe("2026-12-08");
    expect(nextReset(Date.UTC(2026, 11, 7, 12, 0), two)).toBe(Date.UTC(2026, 11, 7, 23, 0));
  });
  it("summer: Prague is UTC+2, so the day turns at 22:00 UTC", () => {
    expect(firmDay(Date.UTC(2026, 6, 7, 21, 59), two)).toBe("2026-07-07");
    expect(firmDay(Date.UTC(2026, 6, 7, 22, 0), two)).toBe("2026-07-08");
  });
});

describe("FTMO 2-Step", () => {
  it("daily limit comes from the balance at midnight (FTMO's example: $102,000 → $97,000)", () => {
    const d1 = Date.UTC(2026, 11, 7, 12);
    const d2 = Date.UTC(2026, 11, 8, 12);
    const first = rollDay({}, d1, 100_000, 100_000, 100_000, two);
    // Next day: balance $102,000 but an open trade is $1,500 up. FTMO uses the balance only.
    const next = rollDay(first, d2, 102_000, 103_500, 100_000, two);
    expect(next.dayBase).toBe(102_000);
    const c = checkChallenge(input({ balance: 102_000, equity: 97_000.5, dayBase: next.dayBase }));
    expect(c.dailyFloor).toBe(97_000);
    expect(c.broken).toBeUndefined();
    expect(checkChallenge(input({ equity: 97_000, dayBase: 102_000 })).broken?.rule).toBe("daily");
  });
  it("max loss is static at $90,000", () => {
    expect(checkChallenge(input({ high: 120_000 })).maxFloor).toBe(90_000);
  });
  it("needs 4 trading days (FTMO's example: 3 days is not enough)", () => {
    const at = (d: number) => Date.UTC(2026, 0, d, 10);
    const c = checkChallenge(
      input({ balance: 110_000, equity: 110_000, openTimes: [at(12), at(18), at(18), at(24)] }),
    );
    expect(c.days).toBe(3);
    expect(c.passed).toBe(false);
    const ok = checkChallenge(
      input({ balance: 110_000, equity: 110_000, openTimes: [at(12), at(18), at(24), at(25)] }),
    );
    expect(ok.passed).toBe(true);
  });
  it("leverage and commission depend on the market", () => {
    expect(leverageFor(two, "EUR_USD")).toBe(100);
    expect(leverageFor(two, "XAU_USD")).toBe(50);
    expect(leverageFor(two, "BTCUSDT")).toBe(3.33);
    expect(commissionPerSide(two, "EUR_USD", 1, 100_000) * 2).toBe(5);
    // 1 BTC at $90,000: 0.065% = $58.50 round trip.
    expect(commissionPerSide(two, "BTCUSDT", 1, 90_000) * 2).toBeCloseTo(58.5);
    expect(commissionPerSide(two, "XAU_USD", 1, 400_000) * 2).toBeCloseTo(5.6);
  });
});

describe("FTMO 1-Step", () => {
  it("has no minimum days, a 3% daily limit and no days goal", () => {
    const c = checkChallenge(input({ preset: one }));
    expect(c.goals.some((g) => g.id === "days")).toBe(false);
    expect(c.dailyFloor).toBe(97_000);
  });
  it("max loss trails the balance at each midnight only (FTMO's example)", () => {
    const d = (n: number) => Date.UTC(2026, 11, 6 + n, 12);
    let day = rollDay({}, d(1), 100_000, 100_000, 100_000, one);
    // During day 1 equity reaches $106,000 and the balance ends at $104,000: the line doesn't move yet.
    day = rollDay(day, d(1) + HOUR, 104_000, 106_000, 100_000, one);
    expect(day.high).toBe(100_000);
    day = rollDay(day, d(2), 104_000, 104_000, 100_000, one); // day 2
    expect(checkChallenge(input({ preset: one, high: day.high })).maxFloor).toBe(94_000);
    day = rollDay(day, d(3), 103_000, 103_000, 100_000, one); // day 3: stays at the best
    expect(checkChallenge(input({ preset: one, high: day.high })).maxFloor).toBe(94_000);
  });
  it("Consistency: best day 60% of the profit is not enough (FTMO's example)", () => {
    const at = (n: number) => Date.UTC(2026, 11, 6 + n, 12);
    const closed = [
      { closedAt: at(1), pnl: 6_000 },
      { closedAt: at(2), pnl: -2_000 },
      { closedAt: at(3), pnl: 4_000 },
      { closedAt: at(4), pnl: 2_000 },
    ];
    expect(consistency(closed, one).share).toBe(60);
    const c = checkChallenge(input({ preset: one, balance: 110_000, equity: 110_000, closed }));
    expect(c.goals.find((g) => g.id === "consistency")?.status).toBe("in-progress");
    expect(c.passed).toBe(false);
    // Total $12,000 with the same best day: exactly 50%, passed.
    const more = [...closed, { closedAt: at(5), pnl: 2_000 }];
    const ok = checkChallenge(
      input({ preset: one, balance: 112_000, equity: 112_000, closed: more }),
    );
    expect(ok.passed).toBe(true);
  });
});

describe("FTMO Instant (funded from the start)", () => {
  const instant = presetById("ftmo-instant")!;
  it("has no target, no days, 3% daily and the euro fees from ftmo.com", () => {
    expect(instant.steps).toBe(0);
    expect(instant.fees).toEqual({ 5000: 169, 10000: 339, 25000: 749, 50000: 1499, 100000: 2999 });
    const c = checkChallenge(input({ preset: instant, phase: 0 }));
    expect(c.goals.map((g) => g.id)).toEqual(["consistency", "daily", "max"]);
    expect(c.dailyFloor).toBe(97_000);
    expect(c.passed).toBe(false);
  });
  it("max loss steps up only on a new closed-balance high, never on open profit", () => {
    const t = Date.UTC(2026, 11, 7, 12);
    let day = rollDay({}, t, 100_000, 100_000, 100_000, instant);
    day = rollDay(day, t + HOUR, 100_000, 106_000, 100_000, instant); // open profit only
    expect(day.high).toBe(100_000);
    day = rollDay(day, t + 2 * HOUR, 104_000, 104_000, 100_000, instant); // a trade closes
    expect(day.high).toBe(104_000);
    expect(checkChallenge(input({ preset: instant, phase: 0, high: day.high })).maxFloor).toBe(
      94_000,
    );
    day = rollDay(day, t + 3 * HOUR, 101_000, 101_000, 100_000, instant); // a loss: line stays
    expect(day.high).toBe(104_000);
  });
  it("Consistency: best day at most 30% of the profit to withdraw", () => {
    const at = (n: number) => Date.UTC(2026, 11, 6 + n, 12);
    const closed = [
      { closedAt: at(1), pnl: 4_000 },
      { closedAt: at(2), pnl: 3_000 },
      { closedAt: at(3), pnl: 3_000 },
    ];
    const c = checkChallenge(
      input({ preset: instant, phase: 0, balance: 110_000, equity: 110_000, closed }),
    );
    expect(c.goals.find((g) => g.id === "consistency")?.status).toBe("in-progress");
    const more = [...closed, { closedAt: at(4), pnl: 3_400 }];
    const ok = checkChallenge(
      input({ preset: instant, phase: 0, balance: 113_400, equity: 113_400, closed: more }),
    );
    expect(ok.goals.find((g) => g.id === "consistency")?.status).toBe("passed");
  });
  it("replayed while away, the line ignores open profit", () => {
    const t0 = Date.UTC(2026, 11, 7, 10);
    const r = findBreach({
      preset: instant,
      startingBalance: 100_000,
      balance: 100_000,
      balanceSteps: [],
      trades: [
        { symbol: "EUR_USD", side: "buy", openedAt: t0, pnlAt: (m: number) => (m - 1) * 100_000 },
      ],
      candles: {
        EUR_USD: [
          { time: t0, open: 1, high: 1.05, low: 1, close: 1.05 },
          { time: t0 + 60_000, open: 1.05, high: 1.05, low: 1.04, close: 1.04 },
        ],
      },
      barMs: 60_000,
      from: t0,
      to: t0 + 120_000,
      day: {},
    });
    expect(r.day.high).toBe(100_000);
  });
});

describe("FTMO while nobody watched", () => {
  it("a new day's base is the balance, and the trailing line waits for the day's end", () => {
    const MIN = 60_000;
    const evening = Date.UTC(2026, 11, 7, 22, 58); // 23:58 Prague
    const r = findBreach({
      preset: one,
      startingBalance: 100_000,
      balance: 100_000,
      balanceSteps: [],
      trades: [{ symbol: "BTCUSDT", side: "buy", openedAt: evening, pnlAt: (m) => m - 90_000 }],
      candles: {
        BTCUSDT: [0, 1, 2, 3].map((i) => ({
          time: evening + i * MIN,
          open: 92_000,
          high: 92_000,
          low: 92_000,
          close: 92_000,
        })),
      },
      barMs: MIN,
      from: evening,
      to: evening + 5 * MIN,
      day: { dayKey: "2026-12-07", dayBase: 100_000, high: 100_000 },
    });
    expect(r.breach).toBeUndefined();
    expect(r.day.dayKey).toBe("2026-12-08");
    expect(r.day.dayBase).toBe(100_000); // not 102,000: the open trade doesn't count
    expect(r.day.high).toBe(100_000);
  });
});
