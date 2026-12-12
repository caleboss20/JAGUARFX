import { describe, expect, it } from "vitest";
import type { Bar, HuntMatch, HuntSetup } from "./hunt";
import { alikeRecord, losingRecord, MIN_LOSSES_TO_WARN, orderCheck } from "./lost-setups";

const wave = (k: number, base: number): Bar[] =>
  Array.from({ length: 30 }, (_, i) => {
    const c = base + Math.sin(i / k) * base * 0.01 + i * base * 0.0005;
    return { t: i, o: c, h: c * 1.001, l: c * 0.999, c };
  });
const trade = (id: string, side: "buy" | "sell", pnl: number) => ({
  id,
  symbol: "BTCUSDT",
  side,
  pnl,
  openedAt: 0,
  closedAt: 0,
});

describe("alikeRecord", () => {
  const now = wave(3, 43_000);
  it("counts lookalike wins and losses in the same direction, at any price level", () => {
    const rec = alikeRecord(now, "sell", [
      { trade: trade("a", "sell", -82), bars: wave(3, 41_000) },
      { trade: trade("b", "sell", -20), bars: wave(0.7, 41_000) }, // not alike
      { trade: trade("w", "sell", 50), bars: wave(3, 40_000) },
      { trade: trade("l", "buy", -50), bars: wave(3, 41_000) }, // other direction
    ]);
    expect(rec.wins).toBe(1);
    expect(rec.losses).toBe(1);
    expect(rec.closestLoss?.trade.id).toBe("a");
    expect(rec.closestLoss!.score).toBeGreaterThanOrEqual(80);
  });
});

describe("losingRecord (one voice, honest about chance)", () => {
  it("never warns on a single loss: that's chance, not a pattern", () => {
    expect(MIN_LOSSES_TO_WARN).toBe(2);
    expect(losingRecord({ wins: 0, losses: 1 })).toBe(false);
  });
  it("warns only when losses outnumber wins", () => {
    expect(losingRecord({ wins: 0, losses: 2 })).toBe(true);
    expect(losingRecord({ wins: 2, losses: 2 })).toBe(false);
    expect(losingRecord({ wins: 3, losses: 2 })).toBe(false);
    expect(losingRecord({ wins: 1, losses: 3 })).toBe(true);
  });
});

describe("orderCheck: the trade Hunt suggested is judged by Hunt's record", () => {
  const setup = { id: "s", name: "Sweep of the high, short", direction: "short" } as HuntSetup;
  const match = (id: string, outcome?: HuntMatch["outcome"]) =>
    ({ id, setupId: "s", symbol: "BTCUSDT", outcome }) as HuntMatch;
  const base = { symbol: "BTCUSDT", side: "sell" as const, huntSetup: setup };

  it("Hunt's winning setup: no warning, whatever a lookalike loss says", () => {
    const now = match("now");
    const c = orderCheck({
      ...base,
      huntMatch: now,
      matches: [now, match("a", "win"), match("b", "loss")],
    });
    expect(c).toEqual({ by: "hunt", warn: false, wins: 1, losses: 1, setupName: setup.name });
  });
  it("Hunt's losing setup: warns with Hunt's own numbers", () => {
    const now = match("now");
    const c = orderCheck({
      ...base,
      huntMatch: now,
      matches: [now, match("a", "loss"), match("b", "loss"), match("c", "win")],
    });
    expect(c).toMatchObject({ by: "hunt", warn: true, wins: 1, losses: 2 });
  });
  it("not the trade Hunt suggested (other side, other market, avoided setup): lookalike check", () => {
    const now = match("now");
    expect(orderCheck({ ...base, side: "buy", huntMatch: now, matches: [now] }).by).toBe(
      "lookalike",
    );
    expect(orderCheck({ ...base, symbol: "ETHUSDT", huntMatch: now, matches: [now] }).by).toBe(
      "lookalike",
    );
    expect(
      orderCheck({ ...base, huntSetup: { ...setup, avoid: true }, huntMatch: now, matches: [now] })
        .by,
    ).toBe("lookalike");
    expect(orderCheck({ symbol: "BTCUSDT", side: "sell", matches: [] }).by).toBe("lookalike");
  });
});
