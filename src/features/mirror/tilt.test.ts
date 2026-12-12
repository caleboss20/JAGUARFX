import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import { tiltDays, tiltLine, tiltMoments, weekTilt } from "./tilt";

const MIN = 60_000;
/** Noon today, local time, so every trade below stays on one day. */
const NOON = new Date(new Date().setHours(12, 0, 0, 0)).getTime();
let n = 0;
/** A long trade risking $10 (1R) unless changed. */
const trade = (openMin: number, closeMin: number, p: Partial<MirrorTrade> = {}): MirrorTrade => ({
  id: `t${++n}`,
  symbol: "BTCUSDT",
  side: "buy",
  entry: 100,
  exit: 100,
  stopLoss: 90,
  initialStopLoss: 90,
  size: 1,
  pnl: 0,
  openedAt: NOON + openMin * MIN,
  closedAt: NOON + closeMin * MIN,
  reason: "stop-loss",
  ...p,
});

describe("tilt moments", () => {
  it("sees a fast re-entry and a size jump after a loss", () => {
    const loss = trade(0, 10, { pnl: -10 });
    const next = trade(13, 30, { size: 3, pnl: 5 }); // 3 minutes later, 3x the risk
    const signs = tiltMoments([loss, next]).map((m) => m.sign);
    expect(signs).toEqual(["fast", "size"]);
  });

  it("sees carrying on after two losses in a row", () => {
    const a = trade(0, 10, { pnl: -10 });
    const b = trade(60, 70, { pnl: -10 });
    const c = trade(130, 140, { pnl: 5 });
    const m = tiltMoments([a, b, c]);
    expect(m.map((x) => x.sign)).toEqual(["streak"]);
    expect(m[0].text).toMatch(/2 losses in a row/);
  });

  it("nothing after a win, or after a calm wait", () => {
    const win = trade(0, 10, { pnl: 10 });
    const fast = trade(12, 20, { size: 3 });
    const loss = trade(30, 40, { pnl: -10 });
    const later = trade(100, 110);
    expect(tiltMoments([win, fast, loss, later])).toEqual([]);
  });
});

describe("tilt by day and week", () => {
  it("scores today and averages over trading days only", () => {
    const loss = trade(0, 10, { pnl: -10 });
    const next = trade(13, 30, { size: 3, pnl: 5 });
    const days = tiltDays([loss, next], NOON + 60 * MIN);
    expect(days).toHaveLength(7);
    expect(days[6].score).toBe(65);
    expect(weekTilt(days)).toBe(65);
    expect(tiltLine(days)).toMatch(/1 of your 1 trading days were on tilt/);
  });

  it("a calm week says so", () => {
    const days = tiltDays([trade(0, 10, { pnl: 10 }), trade(30, 40)], NOON + 60 * MIN);
    expect(weekTilt(days)).toBe(0);
    expect(tiltLine(days)).toMatch(/Calm on all/);
  });
});
