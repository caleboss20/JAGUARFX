import { describe, expect, it } from "vitest";
import {
  apexAccess,
  apexOrderBlock,
  APEX_QUIZ,
  depositsDue,
  depositTime,
  lossInLife,
  monthlyStatements,
  stopMoveAllowed,
  wildRound,
} from "./apex";

const DAY = 86_400_000;
const now = 100 * DAY;

describe("Apex: getting in (graduating from Wild)", () => {
  const base = { wildStart: 50, wildBalance: 65, wildOpen: 0, hasLiveApex: false, now };
  const wild = { since: now - 31 * DAY };

  it("needs a Wild account alive 30 days", () => {
    expect(apexAccess(base).ok).toBe(false);
    expect(apexAccess({ ...base, wild: { since: now - 12 * DAY } })).toMatchObject({
      ok: false,
      daysLeft: 18,
    });
    expect(apexAccess({ ...base, wild: { since: 0, blownAt: now - DAY } }).ok).toBe(false);
  });

  it("starts Apex with exactly the Wild balance: Kofi, $50 grown to $65", () => {
    expect(apexAccess({ ...base, wild })).toEqual({ ok: true, amount: 65 });
  });

  it("needs the 5% target after 30 days: $1,000 must end at $1,050", () => {
    const r = apexAccess({ ...base, wild, wildStart: 1000, wildBalance: 1021 });
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toMatch(/\+2\.1%.*\$1050\.00/);
    expect(apexAccess({ ...base, wild, wildStart: 1000, wildBalance: 1050 }).ok).toBe(true);
  });

  it("pauses the count below the line, and restarts it from day 1 above it", () => {
    // Fell to $850 (below $900): paused, whatever the balance later.
    const below = apexAccess({
      ...base,
      wild: { ...wild, belowLineAt: now - 5 * DAY },
      wildStart: 1000,
      wildBalance: 1060,
    });
    expect(below).toMatchObject({ ok: false, daysLeft: 30 });
    // Back above 12 days ago: day 12, target still $1,050 (never lowered).
    const back = wildRound({
      since: now - 60 * DAY,
      cleanSince: now - 12 * DAY,
      start: 1000,
      balance: 1060,
      now,
    });
    expect(back).toMatchObject({ days: 12, target: 1050, line: 900, timeDone: false });
  });

  it("warns near the line ($930) before the line ($900)", () => {
    const r = (balance: number) => wildRound({ since: 0, start: 1000, balance, now });
    expect(r(925)).toMatchObject({ nearLine: true, belowLine: false });
    expect(r(899)).toMatchObject({ belowLine: true, days: 0 });
    expect(r(1000)).toMatchObject({ nearLine: false });
  });

  it("needs nothing open in Wild (its money moves over)", () => {
    expect(apexAccess({ ...base, wild, wildOpen: 1 }).ok).toBe(false);
  });

  it("stays closed 30 days after a blown Apex, and one at a time", () => {
    const cool = apexAccess({ ...base, wild, lastApexBlownAt: now - 10 * DAY });
    expect(cool).toMatchObject({ ok: false, daysLeft: 20 });
    expect(apexAccess({ ...base, wild, hasLiveApex: true }).ok).toBe(false);
  });

  it("has a quiz whose answers are real options", () => {
    for (const q of APEX_QUIZ) expect(q.options[q.answer]).toBeDefined();
  });
});

describe("Apex: monthly deposit", () => {
  it("is due on each monthly anniversary", () => {
    const since = new Date(2026, 11, 4, 10).getTime();
    expect(depositsDue(since, new Date(2027, 0, 3).getTime())).toBe(0);
    expect(depositsDue(since, new Date(2027, 0, 4, 11).getTime())).toBe(1);
    expect(depositsDue(since, new Date(2027, 3, 5).getTime())).toBe(4);
    expect(new Date(depositTime(since, 2)).getMonth()).toBe(1);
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

  it("shows deposits, and months with only a deposit", () => {
    const dec = new Date(2026, 11, 10).getTime();
    const jan = new Date(2027, 0, 4).getTime();
    const rows = monthlyStatements(
      165,
      [{ closedAt: dec, pnl: 15, fees: 0 }],
      [{ at: jan, amount: 100 }],
    );
    expect(rows.map((r) => [r.key, r.start, r.deposits, r.net, r.end])).toEqual([
      ["2027-01", 65, 100, 0, 165],
      ["2026-12", 50, 0, 15, 65],
    ]);
  });
});

describe("minimum trading days", () => {
  it("one lucky trade and 30 days of waiting doesn't graduate", () => {
    const now = 40 * DAY;
    const base = {
      wild: { since: 0 },
      wildStart: 1000,
      wildBalance: 1100,
      wildOpen: 0,
      hasLiveApex: false,
      now,
    };
    const one = apexAccess({ ...base, wildTradeTimes: [DAY] });
    expect(one.ok).toBe(false);
    expect(!one.ok && one.reason).toMatch(/traded on 1 different day/);
    const ten = Array.from({ length: 10 }, (_, i) => (i + 1) * DAY + 3_600_000);
    expect(apexAccess({ ...base, wildTradeTimes: ten }).ok).toBe(true);
  });
});
