import { describe, expect, it } from "vitest";
import { presetById } from "@/features/challenge/rules";
import {
  challengeAfterBar,
  challengeResultLine,
  readChallenge,
  type BtChallenge,
} from "./backtest-challenge";
import { sessionStats, type Bar, type BtOpen, type BtTrade } from "./backtest-engine";

// Equity Edge 1-Step Legacy: target 10%, daily loss 4%, max loss 6% trailing, 2 days.
const preset = presetById("ee-1-legacy")!;
const START = 10_000;
const H = 3600;
/** Tuesday 8 Dec 2026, 10:00 UTC, in seconds. */
const T0 = Date.UTC(2026, 11, 8, 10) / 1000;
const bar = (time: number, low: number, high: number, close = (low + high) / 2): Bar => ({
  time,
  open: close,
  high,
  low,
  close,
});
const fresh: BtChallenge = { presetId: preset.id, phase: 1 };
/** BTC: 1 unit, so $1 of price is $1 of profit or loss. */
const buy = (entry: number, openedAt = T0): BtOpen => ({
  id: "o",
  side: "buy",
  entry,
  stop: entry - 1000,
  size: 1,
  risk: 1000,
  openedAt,
});
const closed = (pnl: number, openedAt: number, closedAt = openedAt + H): BtTrade => ({
  ...buy(50_000, openedAt),
  exit: 50_000 + pnl,
  closedAt,
  reason: "manual",
  pnl,
  r: pnl / 1000,
});
const step = (c: BtChallenge, b: Bar, open: BtOpen[], trades: BtTrade[]) =>
  challengeAfterBar(c, preset, { symbol: "BTCUSDT", startingBalance: START, bar: b, open, trades });

describe("a prop-firm challenge in a backtest", () => {
  it("fails at the candle whose worst price breaks the daily loss limit", () => {
    // Down $399 at the low: still inside the 4% ($400) daily limit.
    const ok = step(fresh, bar(T0 + H, 49_601, 50_100), [buy(50_000)], []);
    expect(ok.challenge.result).toBeUndefined();
    // Down $400 at the low: the floor is touched, the challenge fails.
    const bad = step(ok.challenge, bar(T0 + 2 * H, 49_600, 50_050), [buy(50_000)], []);
    expect(bad.challenge.result).toEqual({ status: "failed", at: T0 + 2 * H, rule: "daily" });
    expect(challengeResultLine(bad.challenge.result!, preset)).toContain("daily loss limit (4%");
  });

  it("passes with the target reached, nothing open and enough trading days", () => {
    const day2 = T0 + 24 * H;
    const trades = [closed(500, T0), closed(600, day2)];
    const r = step(fresh, bar(day2 + 2 * H, 50_000, 50_010), [], trades);
    expect(r.check.days).toBe(2);
    expect(r.challenge.result).toEqual({ status: "passed", at: day2 + 2 * H });
  });

  it("not before the minimum trading days, even past the target", () => {
    const r = step(fresh, bar(T0 + 3 * H, 50_000, 50_010), [], [closed(1100, T0)]);
    expect(r.challenge.result).toBeUndefined();
    expect(r.check.goals.find((g) => g.id === "days")?.status).toBe("in-progress");
  });

  it("the result is frozen once decided, like a locked account", () => {
    const failed: BtChallenge = { ...fresh, result: { status: "failed", at: 1, rule: "max" } };
    const r = step(failed, bar(T0, 50_000, 60_000), [], [closed(5000, T0)]);
    expect(r.challenge).toBe(failed);
  });

  it("reads only a challenge it understands from saved data", () => {
    expect(readChallenge({ presetId: "ftmo-2", phase: 2 })).toBeTruthy();
    expect(readChallenge({ presetId: "ftmo-2", phase: 3 })).toBeUndefined();
    expect(readChallenge("junk")).toBeUndefined();
    expect(readChallenge(null)).toBeUndefined();
    // Damaged parts are dropped, the challenge kept.
    expect(
      readChallenge({ presetId: "ftmo-2", phase: 1, day: "odd", result: { status: "x", at: 1 } }),
    ).toEqual({ presetId: "ftmo-2", phase: 1, day: undefined, result: undefined, free: false });
  });
});

describe("results by session", () => {
  it("counts each trade in the session it opened in; the overlap counts in both", () => {
    const at = (h: number) => Date.UTC(2026, 11, 8, h) / 1000;
    const stats = sessionStats([
      { openedAt: at(2), pnl: -10, r: -1 }, // Asia
      { openedAt: at(9), pnl: 20, r: 2 }, // London
      { openedAt: at(13), pnl: 30, r: 3 }, // London and New York
      { openedAt: at(22), pnl: 5, r: 0.5 }, // none of them
    ]);
    expect(stats).toEqual([
      { session: "Asia", trades: 1, winRate: 0, totalR: -1 },
      { session: "London", trades: 2, winRate: 100, totalR: 5 },
      { session: "New York", trades: 1, winRate: 100, totalR: 3 },
    ]);
  });
});
