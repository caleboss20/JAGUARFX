/** Your own safety stop in a real challenge account (paper-engine.ts with safety-stop.ts). */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPaperState,
  lockReason,
  onPrice,
  placeOrder,
  setChallengeSafety,
  startChallenge,
  switchAccount,
} from "./paper-engine";

// Accounts live in storage: a small in-memory one, so a new challenge keeps its $100,000.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
  clear: () => store.clear(),
});

afterEach(() => vi.useRealTimers());

/** A $100,000 FTMO 2-Step challenge (5% daily, 10% max), with a 4% / 8% safety stop. */
function challengeWithStop(mode: "lock" | "warn") {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 16, 11, 0)); // a Wednesday
  const id = startChallenge("ftmo-2", 100_000);
  expect(id).toBeTruthy();
  switchAccount(id!, { quiet: true });
  expect(setChallengeSafety(id!, { dailyPct: 4, maxPct: 8, mode })).toBeNull();
  // A 1 BTC buy whose stop costs a little over 4% (but under the firm's 5%).
  expect(
    placeOrder({
      symbol: "BTCUSDT",
      displayName: "BTC/USD",
      side: "buy",
      type: "market",
      price: 50_000,
      size: 1,
      stopLoss: 45_850,
      leverage: 1,
    }),
  ).toBeNull();
  // Live prices a second apart (a longer silence would be a gap for catch-up to replay).
  vi.setSystemTime(new Date(2026, 11, 16, 11, 0, 1));
  onPrice("BTCUSDT", 45_800);
  return id!;
}

describe("the safety stop in a challenge", () => {
  it("refuses numbers at or above the firm's limit", () => {
    const id = startChallenge("ftmo-2", 100_000)!;
    expect(setChallengeSafety(id, { dailyPct: 5, mode: "lock" })).toMatch(/below the firm's 5%/);
  });

  it("lock: once reached, new trades wait (the firm's own limit isn't broken)", () => {
    challengeWithStop("lock");
    const s = getPaperState();
    expect(s.positions).toHaveLength(0); // the trade's own stop closed it
    expect(100_000 - s.balance).toBeGreaterThan(4000);
    expect(100_000 - s.balance).toBeLessThan(5000);
    expect(s.challenge?.failedAt).toBeUndefined();
    expect(s.challenge?.safety?.hitDay).toBeTruthy();
    expect(lockReason(s, "BTCUSDT")).toMatch(/your 4% daily stop/);
  });

  it("warn: reached and recorded, but trading stays open", () => {
    challengeWithStop("warn");
    const s = getPaperState();
    expect(s.challenge?.safety?.hitDay).toBeTruthy();
    expect(lockReason(s, "BTCUSDT")).toBeNull();
  });

  it("switching it off unlocks trading at once", () => {
    const id = challengeWithStop("lock");
    expect(setChallengeSafety(id, null)).toBeNull();
    expect(lockReason(getPaperState(), "BTCUSDT")).toBeNull();
  });
});

describe("the safety stop with the tab closed (server watcher)", () => {
  it("holds a waiting order for the rest of the firm's day after the daily stop", async () => {
    const { watchMarket } = await import("./server-watch");
    const { firmDay, presetById } = await import("@/features/challenge/rules");
    type Saved = Parameters<typeof watchMarket>[0];
    const t0 = Date.UTC(2026, 11, 16, 12);
    const hitDay = firmDay(t0, presetById("ftmo-2"));
    const s = {
      startingBalance: 100_000,
      balance: 95_900,
      positions: [],
      closed: [],
      pending: [
        {
          id: "o1",
          symbol: "BTCUSDT",
          displayName: "BTC/USD",
          side: "buy" as const,
          type: "limit" as const,
          price: 50_000,
          size: 0.1,
          stopLoss: 49_000,
          leverage: 1,
          createdAt: t0 - 3_600_000,
        },
      ],
      challenge: {
        preset: "ftmo-2",
        phase: 1,
        tryNo: 1,
        since: t0 - 86_400_000,
        safety: { dailyPct: 4, maxPct: 8, mode: "lock" as const, hitDay },
      },
    } as unknown as Saved;
    const candles = [{ time: t0, open: 50_100, high: 50_100, low: 49_900, close: 50_000 }];
    expect(watchMarket(s, "BTCUSDT", candles, 60_000, t0 - 3_600_000).filled).toEqual([]);
    const warnOnly = {
      ...s,
      challenge: { ...s.challenge!, safety: { ...s.challenge!.safety!, mode: "warn" as const } },
    };
    expect(watchMarket(warnOnly, "BTCUSDT", candles, 60_000, t0 - 3_600_000).filled).toEqual([
      "o1",
    ]);
  });
});

describe("a change from another device (cloud sync)", () => {
  it("shows at once: the engine re-reads the account when sync takes it in", async () => {
    const { applyLive } = await import("@/features/cloud/live-keys");
    const { keyFor } = await import("./paper-engine");
    const loadAccountsForTest = () => JSON.parse(localStorage.getItem("jaguar-paper-accounts")!);
    const id = challengeWithStop("warn");
    const key = keyFor(id);
    expect(loadAccountsForTest().active).toBe(id);
    // The other device moved the balance (as if it closed a trade); sync writes it here.
    const other = { ...JSON.parse(localStorage.getItem(key)!), balance: 123_456 };
    localStorage.setItem(key, JSON.stringify(other));
    expect(getPaperState().balance).not.toBe(123_456); // still the copy in memory
    expect(applyLive([key])).toBe(true);
    expect(getPaperState().balance).toBe(123_456);
  });
});
