/** Guardrail locks the server applies while the tab is closed (fill-hold.ts). */
import { describe, expect, it } from "vitest";
import { dayGuardFor, fillsHeld } from "./fill-hold";

const H = 3_600_000;
const day = new Date(2026, 11, 17, 0, 0, 0, 0).getTime();
const loss = (closedAt: number, pnl: number) => ({ openedAt: closedAt - H, closedAt, pnl });

describe("dayGuardFor", () => {
  const limits = {
    locks: true,
    lossLimit: 200,
    maxTrades: 5,
    profitLocks: false,
    profitTarget: Infinity,
  };

  it("keeps the locking limits and the bounds of the local day", () => {
    const g = dayGuardFor(limits, day + 10 * H)!;
    expect(g).toEqual({
      dayStart: day,
      until: new Date(2026, 11, 18).getTime(),
      lossLimit: 200,
      maxTrades: 5,
    });
  });

  it("is nothing when the plan only warns", () => {
    expect(dayGuardFor({ ...limits, locks: false }, day)).toBeUndefined();
  });

  it("leaves out limits that are switched off", () => {
    expect(dayGuardFor({ ...limits, maxTrades: Infinity }, day)).not.toHaveProperty("maxTrades");
  });
});

describe("fillsHeld", () => {
  const dayGuard = { dayStart: day, until: day + 24 * H, lossLimit: 200 };

  it("holds fills once today's closed loss reaches the limit", () => {
    const s = {
      positions: [],
      closed: [loss(day + 9 * H, -150), loss(day + 10 * H, -60)],
      dayGuard,
    };
    expect(fillsHeld(s, day + 9.5 * H)).toBe(false); // only -150 so far
    expect(fillsHeld(s, day + 11 * H)).toBe(true); // -210
  });

  it("ignores yesterday's losses and ends with the day", () => {
    const s = { positions: [], closed: [loss(day - H, -500)], dayGuard };
    expect(fillsHeld(s, day + H)).toBe(false);
    const today = { positions: [], closed: [loss(day + H, -500)], dayGuard };
    expect(fillsHeld(today, day + 25 * H)).toBe(false); // a new day: limits reset
  });

  it("holds at the trades-per-day cap and a locked profit target", () => {
    const capped = {
      positions: [{ openedAt: day + H }],
      closed: [loss(day + 2 * H, 10)],
      dayGuard: { dayStart: day, until: day + 24 * H, maxTrades: 2 },
    };
    expect(fillsHeld(capped, day + 3 * H)).toBe(true);
    const target = {
      positions: [],
      closed: [loss(day + 2 * H, 300)],
      dayGuard: { dayStart: day, until: day + 24 * H, profitTarget: 250 },
    };
    expect(fillsHeld(target, day + 3 * H)).toBe(true);
  });

  it("never holds without a guard (old saved accounts)", () => {
    expect(fillsHeld({ positions: [], closed: [loss(day + H, -9999)] }, day + 2 * H)).toBe(false);
  });
});

describe("the server's minute watcher", () => {
  it("leaves a waiting order unfilled once the day's loss limit is reached", async () => {
    const { watchMarket } = await import("./server-watch");
    type Saved = Parameters<typeof watchMarket>[0];
    const t0 = day + 10 * H;
    const s = {
      startingBalance: 10_000,
      balance: 9_700,
      positions: [],
      closed: [{ ...loss(day + 9 * H, -300), id: "x" }],
      pending: [
        {
          id: "o1",
          symbol: "BTCUSDT",
          displayName: "BTC/USD",
          side: "buy" as const,
          type: "limit" as const,
          price: 50_000,
          size: 0.01,
          stopLoss: 49_000,
          leverage: 10,
          createdAt: t0 - H,
        },
      ],
      dayGuard: { dayStart: day, until: day + 24 * H, lossLimit: 200 },
    };
    const candles = [{ time: t0, open: 50_100, high: 50_100, low: 49_900, close: 50_000 }];
    const held = watchMarket(s as unknown as Saved, "BTCUSDT", candles, 60_000, t0 - H);
    expect(held.filled).toEqual([]);
    expect(held.state.pending).toHaveLength(1);

    const free = watchMarket(
      { ...s, dayGuard: undefined } as unknown as Saved,
      "BTCUSDT",
      candles,
      60_000,
      t0 - H,
    );
    expect(free.filled).toEqual(["o1"]);
  });
});
