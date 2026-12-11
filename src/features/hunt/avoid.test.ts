import { describe, expect, it } from "vitest";
import {
  avoidLine,
  avoidRecord,
  avoidVerdict,
  badSide,
  lastTimeMove,
  type YourTrade,
} from "./avoid";
import type { HuntMatch } from "./hunt";

const H = 3_600_000;
const match = (id: string, outcome?: HuntMatch["outcome"], firedAt = 10 * H): HuntMatch => ({
  id,
  setupId: "s",
  symbol: "BTCUSDT",
  interval: "1h",
  time: firedAt,
  score: 90,
  bars: [],
  firedAt,
  status: "new",
  ...(outcome ? { outcome } : {}),
});
// You lost a long here: price then went down, so the setup's direction is short.
const setup = { direction: "short" as const };
const bought = (openedAt: number, pnl?: number): YourTrade => ({
  symbol: "BTCUSDT",
  side: "buy",
  openedAt,
  ...(pnl === undefined ? {} : { pnl }),
});

describe("a warning to avoid a setup", () => {
  it("the bad trade is the other way from the move", () => {
    expect(badSide({ direction: "short" })).toBe("buy");
    expect(badSide({ direction: "long" })).toBe("sell");
  });
  it("you listened and price did the same again: a loss saved", () => {
    expect(avoidVerdict(match("a", "win"), setup, [], 48 * H).verdict).toBe("saved");
  });
  it("you listened but it would have worked", () => {
    expect(avoidVerdict(match("a", "loss"), setup, [], 48 * H).verdict).toBe("missed-win");
  });
  it("you took it anyway", () => {
    expect(avoidVerdict(match("a", "win"), setup, [bought(11 * H, -40)], 48 * H).verdict).toBe(
      "lost-anyway",
    );
    expect(avoidVerdict(match("a"), setup, [bought(11 * H, 25)], 48 * H).verdict).toBe(
      "won-anyway",
    );
    expect(avoidVerdict(match("a"), setup, [bought(11 * H)], 48 * H).verdict).toBe("open");
  });
  it("ignores trades before the warning, long after it, the other way or on another market", () => {
    const others: YourTrade[] = [
      bought(9 * H, -10),
      bought(70 * H, -10),
      { ...bought(11 * H, -10), side: "sell" },
      { ...bought(11 * H, -10), symbol: "ETHUSDT" },
    ];
    expect(avoidVerdict(match("a", "win"), setup, others, 48 * H).verdict).toBe("saved");
  });
});

it("adds up the record and the accuracy", () => {
  const ms = [
    match("1", "win"),
    match("2", "win", 100 * H),
    match("3", "loss", 200 * H),
    match("4"),
  ];
  const rec = avoidRecord(ms, setup, [bought(101 * H, -30)], 48 * H);
  expect(rec).toMatchObject({
    warnings: 4,
    saved: 1,
    lostAnyway: 1,
    missedWin: 1,
    decided: 3,
    right: 2,
    lostUsd: 30,
  });
  expect(rec.accuracy).toBeCloseTo(2 / 3);
  expect(avoidLine(rec)).toBe(
    "Right 2 of 3 times (67%). You listened and dodged 1 loss. You traded it anyway 1 time and lost $30.00. It would have worked 1 time.",
  );
  expect(avoidLine(avoidRecord([], setup, [], H))).toBeUndefined();
});

it("says where price went last time", () => {
  const bar = (c: number, h = c, l = c) => ({ t: 0, o: c, h, l, c });
  expect(
    lastTimeMove({
      direction: "short",
      at: 0,
      bars: [bar(100), bar(99, 100, 97), bar(98, 99, 95)],
    }),
  ).toBe(5);
  expect(lastTimeMove({ direction: "long", at: 0, bars: [bar(100)] })).toBeNull();
});
