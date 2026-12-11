import { describe, expect, it } from "vitest";
import {
  breakEndsAt,
  checkOrder,
  DEFAULT_RISK,
  inSessions,
  lossStreak,
  revengeWindowMs,
  revengeCheckDue,
  type OrderContext,
} from "./plan-rules";

const at = (h: number) => Date.UTC(2026, 11, 3, h, 30);
const ok: OrderContext = {
  riskPercent: 1,
  rewardRisk: 2,
  hasStop: true,
  now: at(9),
  tradesToday: 0,
  lossToday: 0,
  startingBalance: 10_000,
  streak: { count: 0 },
};

describe("checkOrder", () => {
  it("passes an order that follows the plan", () => {
    expect(checkOrder(DEFAULT_RISK, ok)).toEqual([]);
  });

  it("daily profit target: off by default, warns by default, locks if you chose it", () => {
    expect(checkOrder(DEFAULT_RISK, { ...ok, profitToday: 900 })).toEqual([]);
    const on = { ...DEFAULT_RISK, dailyProfitPct: 2 }; // $200 on $10,000
    expect(checkOrder(on, { ...ok, profitToday: 150 })).toEqual([]);
    expect(checkOrder(on, { ...ok, profitToday: 200 })[0]).toMatchObject({
      id: "profit",
      level: "warn",
    });
    expect(checkOrder({ ...on, profitMode: "lock" }, { ...ok, profitToday: 250 })[0]).toMatchObject(
      { id: "profit", level: "stop" },
    );
  });

  it("warns when risking too much, with a one-click fix", () => {
    const [issue] = checkOrder(DEFAULT_RISK, { ...ok, riskPercent: 3 });
    expect(issue).toMatchObject({ id: "risk", level: "warn", fixRiskPercent: 1 });
  });

  it("warns on a small reward : risk, a missing stop and outside hours", () => {
    const ids = checkOrder(
      { ...DEFAULT_RISK, sessions: ["New York"] },
      { ...ok, rewardRisk: 1.2, hasStop: false, now: at(3) },
    ).map((i) => i.id);
    expect(ids).toEqual(["stop", "rr", "session"]);
  });

  it("stops trading at the daily limits", () => {
    const issues = checkOrder(DEFAULT_RISK, { ...ok, tradesToday: 3, lossToday: 300 });
    expect(issues.map((i) => [i.id, i.level])).toEqual([
      ["loss", "stop"],
      ["trades", "stop"],
    ]);
  });

  it("lets you switch any guardrail off, or be warned instead of locked out", () => {
    const off = { ...DEFAULT_RISK, riskPerTradePct: 0, maxTradesPerDay: 0, dailyLossPct: 0 };
    expect(checkOrder(off, { ...ok, riskPercent: 5, tradesToday: 9, lossToday: 900 })).toEqual([]);
    const warnOnly = { ...DEFAULT_RISK, limitMode: "warn" as const };
    expect(checkOrder(warnOnly, { ...ok, tradesToday: 3 })[0]).toMatchObject({
      id: "trades",
      level: "warn",
    });
  });

  it("asks for a break after losses in a row, until the break is over", () => {
    const streak = { count: 2, lastLossAt: at(9) - 10 * 60_000 };
    expect(checkOrder(DEFAULT_RISK, { ...ok, streak })[0]).toMatchObject({ id: "break" });
    expect(breakEndsAt(DEFAULT_RISK, streak, at(9) + 60 * 60_000)).toBeUndefined();
  });
});

describe("helpers", () => {
  it("counts losses in a row from the latest trade", () => {
    const trades = [
      { pnl: 5, closedAt: 1 },
      { pnl: -2, closedAt: 2 },
      { pnl: -3, closedAt: 3 },
    ];
    expect(lossStreak(trades)).toEqual({ count: 2, lastLossAt: 3 });
    expect(lossStreak([...trades, { pnl: 1, closedAt: 4 }]).count).toBe(0);
  });
  it("knows the sessions (UTC)", () => {
    expect(inSessions(at(9), ["London"])).toBe(true);
    expect(inSessions(at(9), ["Asia"])).toBe(false);
    expect(inSessions(at(9), [])).toBe(true);
  });
});

describe("the after-a-loss check", () => {
  const MIN = 60_000;
  const loss = { pnl: -20, closedAt: 100 * MIN };
  const win = { pnl: 15, closedAt: 90 * MIN };
  it("asks right after a loss", () => {
    expect(revengeCheckDue({}, [win, loss], 110 * MIN, 0)).toBe(loss.closedAt);
  });
  it("stays quiet after a win, once answered, after the window, or when switched off", () => {
    expect(
      revengeCheckDue({}, [loss, { pnl: 5, closedAt: 105 * MIN }], 110 * MIN, 0),
    ).toBeUndefined();
    expect(revengeCheckDue({}, [loss], 110 * MIN, loss.closedAt)).toBeUndefined();
    expect(revengeCheckDue({}, [loss], loss.closedAt + 15 * MIN + 1, 0)).toBeUndefined();
    expect(revengeCheckDue({ revengeCheck: false }, [loss], 110 * MIN, 0)).toBeUndefined();
    expect(revengeCheckDue({}, [], 110 * MIN, 0)).toBeUndefined();
  });
});

it("the after-a-loss window is yours to choose, 1 to 15 minutes", () => {
  expect(revengeWindowMs({})).toBe(15 * 60_000);
  expect(revengeWindowMs({ revengeMinutes: 5 })).toBe(5 * 60_000);
  expect(revengeWindowMs({ revengeMinutes: 90 })).toBe(15 * 60_000);
  const loss = { pnl: -5, closedAt: 60_000 };
  expect(revengeCheckDue({ revengeMinutes: 5 }, [loss], 7 * 60_000, 0)).toBeUndefined();
  expect(revengeCheckDue({ revengeMinutes: 5 }, [loss], 5 * 60_000, 0)).toBe(60_000);
});
