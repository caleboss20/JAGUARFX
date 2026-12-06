import { describe, expect, it } from "vitest";
import { presetById, rewardStatus, REWARD_EVERY_DAYS } from "./rules";

const DAY = 86_400_000;
const since = Date.UTC(2026, 11, 1, 12);

describe("rewards on a funded account", () => {
  const ee = presetById("ee-2-legacy")!;
  it("waits 14 days, then splits the profit", () => {
    const base = {
      preset: ee,
      startingBalance: 10_000,
      balance: 10_800,
      openTrades: 0,
      since,
      closed: [],
    };
    const early = rewardStatus({ ...base, now: since + 3 * DAY });
    expect(early.ready).toBe(false);
    expect(early.waiting[0]).toContain("11 more days");
    const ok = rewardStatus({ ...base, now: since + REWARD_EVERY_DAYS * DAY });
    expect(ok.ready).toBe(true);
    expect(ok.you).toBe(720);
    expect(ok.firm).toBe(80);
  });
  it("needs profit and every trade closed", () => {
    const r = rewardStatus({
      preset: ee,
      startingBalance: 10_000,
      balance: 9_990,
      openTrades: 1,
      since,
      closed: [],
      now: since + 20 * DAY,
    });
    expect(r.waiting).toEqual(["profit above your starting balance", "every trade closed"]);
  });
  it("checks FTMO Instant's 30% best-day rule", () => {
    const ftmo = presetById("ftmo-instant")!;
    const one = [{ closedAt: since + DAY, pnl: 500 }];
    const r = rewardStatus({
      preset: ftmo,
      startingBalance: 10_000,
      balance: 10_500,
      openTrades: 0,
      since,
      closed: one,
      now: since + 15 * DAY,
    });
    expect(r.ready).toBe(false);
    expect(r.waiting[0]).toContain("30%");
  });
});
