import { describe, expect, it } from "vitest";
import {
  apexAccess,
  apexOrderBlock,
  APEX_QUIZ,
  lossInLife,
  monthlyStatements,
  stopMoveAllowed,
} from "./apex";

const DAY = 86_400_000;
const now = 100 * DAY;

describe("Apex: getting in", () => {
  it("needs a Wild account alive 30 days", () => {
    expect(apexAccess({ wildBalance: 600, hasLiveApex: false, now }).ok).toBe(false);
    const young = apexAccess({
      wild: { since: now - 12 * DAY },
      wildBalance: 600,
      hasLiveApex: false,
      now,
    });
    expect(young).toMatchObject({ ok: false, daysLeft: 18 });
    const blown = apexAccess({
      wild: { since: 0, blownAt: now - DAY },
      wildBalance: 600,
      hasLiveApex: false,
      now,
    });
    expect(blown.ok).toBe(false);
  });

  it("caps the deposit at 10× the Wild balance, from $5,000", () => {
    const wild = { since: now - 31 * DAY };
    expect(apexAccess({ wild, wildBalance: 400, hasLiveApex: false, now }).ok).toBe(false);
    expect(apexAccess({ wild, wildBalance: 2_600, hasLiveApex: false, now })).toEqual({
      ok: true,
      maxDeposit: 26_000,
    });
  });

  it("stays closed 30 days after a blown Apex, and one at a time", () => {
    const wild = { since: 0 };
    const cool = apexAccess({
      wild,
      wildBalance: 1_000,
      lastApexBlownAt: now - 10 * DAY,
      hasLiveApex: false,
      now,
    });
    expect(cool).toMatchObject({ ok: false, daysLeft: 20 });
    expect(apexAccess({ wild, wildBalance: 1_000, hasLiveApex: true, now }).ok).toBe(false);
  });

  it("has a quiz whose answers are real options", () => {
    for (const q of APEX_QUIZ) expect(q.options[q.answer]).toBeDefined();
  });
});

describe("Apex: while trading", () => {
  const base = { balance: 10_000, todayPnl: 0, lossAtStop: 100, now };

  it("allows a normal trade", () => {
    expect(apexOrderBlock(base)).toBeNull();
  });

  it("refuses more than 2% risk", () => {
    expect(apexOrderBlock({ ...base, lossAtStop: 201 })).toMatch(/2% limit/);
    expect(apexOrderBlock({ ...base, lossAtStop: 200 })).toBeNull();
  });

  it("stops the day at 5% down", () => {
    // Started the day at $10,000, lost $500: the balance is now $9,500.
    expect(apexOrderBlock({ ...base, balance: 9_500, todayPnl: -500 })).toMatch(/until tomorrow/);
    expect(apexOrderBlock({ ...base, balance: 9_600, todayPnl: -400 })).toBeNull();
  });

  it("makes you wait 15 minutes after a loss", () => {
    expect(apexOrderBlock({ ...base, lastLossAt: now - 5 * 60_000 })).toMatch(/10 min/);
    expect(apexOrderBlock({ ...base, lastLossAt: now - 16 * 60_000 })).toBeNull();
  });

  it("lets stops move only toward safety", () => {
    expect(stopMoveAllowed("buy", 100, 101)).toBe(true);
    expect(stopMoveAllowed("buy", 100, 99)).toBe(false);
    expect(stopMoveAllowed("sell", 100, 99)).toBe(true);
    expect(stopMoveAllowed("sell", 100, 101)).toBe(false);
  });

  it("says a loss in your own terms", () => {
    expect(lossInLife(250, 5_000, "my rent for a year")).toBe("That's 5% of my rent for a year.");
    expect(lossInLife(250, 5_000, "")).toBeNull();
  });
});

describe("Apex: monthly statement", () => {
  it("works each month back from today's balance", () => {
    const nov = new Date(2026, 10, 15).getTime();
    const dec = new Date(2026, 11, 2).getTime();
    const rows = monthlyStatements(10_300, [
      { closedAt: dec, pnl: 200, fees: 2 },
      { closedAt: dec, pnl: -100, fees: 2, swap: -1 },
      { closedAt: nov, pnl: 200, fees: 2 },
    ]);
    expect(rows.map((r) => [r.key, r.start, r.end, r.trades, r.wins])).toEqual([
      ["2026-12", 10_200, 10_300, 2, 1],
      ["2026-11", 10_000, 10_200, 1, 1],
    ]);
    expect(rows[0].costs).toBe(5);
  });
});
