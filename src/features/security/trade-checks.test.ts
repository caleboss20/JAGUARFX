import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import {
  changedSince,
  GIVE_UP_MS,
  JUDGE_AFTER_MS,
  judgeTrade,
  readSeenTrade,
  standingOf,
  summarizeChecks,
  type TradeCheck,
} from "./trade-checks";

vi.mock("server-only", () => ({}));
vi.mock("@/features/market/forex-feed", () => ({ getForexCandles: vi.fn(async () => []) }));
const { checkTradesOnServer } = await import("./server-trade-checks");

const MIN = 60_000;
const OPENED = 1_800_000_000_000;
const CLOSED = OPENED + 30 * MIN;
const trade = (over: Partial<ClosedTrade> = {}): ClosedTrade => ({
  id: "t1",
  symbol: "BTCUSDT",
  side: "buy",
  size: 0.1,
  entry: 60_000,
  exit: 61_000,
  stopLoss: 59_000,
  openedAt: OPENED,
  closedAt: CLOSED,
  reason: "manual",
  fees: 2,
  pnl: 98,
  ...over,
});
const check = (over: Partial<TradeCheck> = {}): TradeCheck => ({
  trade_id: "t1",
  symbol: "BTCUSDT",
  side: "buy",
  entry: 60_000,
  size: 0.1,
  opened_at: OPENED,
  open_seen_at: OPENED + 40_000,
  exit: 61_000,
  pnl: 98,
  closed_at: CLOSED,
  close_seen_at: CLOSED + 40_000,
  prices: "ok",
  result: "ok",
  note: null,
  ...over,
});
const real = { entry: { low: 59_990, high: 60_010 }, exits: [{ low: 60_990, high: 61_010 }] };

describe("what a recorded trade is worth", () => {
  it("is proven only when the server saw it open and close at the time", () => {
    expect(standingOf(check())).toBe("proven");
    // Typed in after the move: real prices, right sums, but never seen open.
    expect(standingOf(check({ open_seen_at: null }))).toBe("late");
    expect(standingOf(check({ open_seen_at: OPENED + 20 * MIN }))).toBe("late");
    expect(standingOf(check({ close_seen_at: CLOSED + 60 * MIN }))).toBe("late");
  });

  it("is wrong when a check failed, or when the trade was edited afterwards", () => {
    expect(standingOf(check({ prices: "wrong" }))).toBe("wrong");
    expect(standingOf(check({ result: "wrong" }))).toBe("wrong");
    expect(standingOf(check(), trade())).toBe("proven");
    expect(standingOf(check(), trade({ pnl: 9_800 }))).toBe("wrong");
  });

  it("says so when it couldn't be checked, or isn't yet", () => {
    expect(standingOf(check({ result: "unchecked" }))).toBe("unchecked");
    expect(standingOf(check({ prices: null, result: null }))).toBe("checking");
  });

  it("counts an account's trades, and the ones that disappeared", () => {
    const sum = summarizeChecks(
      [
        check(),
        check({ trade_id: "t2", open_seen_at: null }),
        check({ trade_id: "deleted-loser", pnl: -500 }),
        check({ trade_id: "still-open", exit: null, pnl: null, closed_at: null }),
      ],
      [trade(), trade({ id: "t2" })],
      ["still-open"],
    );
    expect(sum).toEqual({ proven: 1, late: 1, wrong: 0, unchecked: 0, checking: 0, gone: 1 });
  });
});

describe("judging a closed trade", () => {
  const later = CLOSED + JUDGE_AFTER_MS;

  it("waits for the minute to finish, then for its prices, then gives up", () => {
    expect(judgeTrade(trade(), null, real, CLOSED + MIN)).toBeNull();
    expect(judgeTrade(trade(), null, { exits: [undefined] }, later)).toBeNull();
    expect(judgeTrade(trade(), null, { exits: [undefined] }, CLOSED + GIVE_UP_MS)?.prices).toBe(
      "unchecked",
    );
    expect(judgeTrade(trade(), null, real, later)).toMatchObject({ prices: "ok", result: "ok" });
  });

  it("catches an entry edited while the trade was open", () => {
    const seen = check({ exit: null, pnl: null, closed_at: null, prices: null, result: null });
    expect(changedSince(trade(), seen)).toBe(false);
    const edited = trade({ entry: 55_000, pnl: 598 });
    expect(judgeTrade(edited, seen, real, later)?.result).toBe("wrong");
    expect(judgeTrade(trade({ openedAt: OPENED - MIN }), seen, real, later)?.result).toBe("wrong");
  });

  it("doesn't call a wrong clock a lie", () => {
    expect(judgeTrade(trade(), null, real, OPENED)).toMatchObject({
      prices: "unchecked",
      result: "unchecked",
    });
  });
});

describe("reading a trade from a saved account", () => {
  it("leaves out what can't be read, and markets Jaguar doesn't list", () => {
    expect(readSeenTrade(trade(), false)).not.toBeNull();
    for (const bad of [
      null,
      5,
      { id: "x" },
      trade({ symbol: "http://evil.example" }),
      trade({ size: -1 }),
      trade({ closedAt: 1e300 }),
      trade({ openedAt: 1e300 }),
      { ...trade(), side: "up" },
    ])
      expect(readSeenTrade(bad, false)).toBeNull();
  });

  it("uses the size a trade opened with, when part of it has closed", () => {
    const open = { ...trade(), size: 0.05, startSize: 0.1, exit: undefined };
    expect(readSeenTrade(open, true)?.size).toBe(0.1);
  });
});

describe("checkTradesOnServer", () => {
  const NOW = CLOSED + JUDGE_AFTER_MS + MIN;
  const saves: { looked: string | null; seen: { id: string; prices?: string }[] }[] = [];
  const db = (trades: unknown[], failSave = false) => ({
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (args.secret !== "s3cret") return { data: null, error: { message: "not allowed" } };
      if (name === "checks_fetch")
        return {
          data: [{ user_id: "u", key: "jaguar-paper-v1", updated_at: "v1", trades, more: false }],
          error: null,
        };
      const save = { looked: args.looked as string | null, seen: args.seen as never[] };
      saves.push(save);
      return { data: null, error: failSave && save.seen.length ? { message: "refused" } : null };
    }),
  });
  /** Binance's minute: the entry's or the exit's price, whichever was asked for. */
  const fetchMock = vi.fn(async (url: string) => {
    const start = Number(new URL(url).searchParams.get("startTime"));
    const p = start < CLOSED - MIN ? 60_000 : 61_000;
    return new Response(JSON.stringify([[start, p, p + 5, p - 5, p, 1]]));
  });
  const run = (trades: unknown[], failSave = false, secret = "s3cret") =>
    checkTradesOnServer(db(trades, failSave) as never, secret, NOW, NOW + 30_000);

  beforeEach(() => {
    saves.length = 0;
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    fetchMock.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("writes an open trade down and marks the account as looked at", async () => {
    expect(await run([{ open: true, known: null, trade: trade() }])).toMatchObject({ seen: 1 });
    expect(saves).toHaveLength(1);
    expect(saves[0].looked).toBe("v1");
    expect(saves[0].seen[0]).not.toHaveProperty("exit");
  });

  it("records a close first, then its verdict", async () => {
    expect(await run([{ open: false, known: null, trade: trade() }])).toMatchObject({ judged: 1 });
    expect(saves.map((s) => [s.looked, s.seen[0].prices])).toEqual([
      [null, undefined],
      ["v1", "ok"],
    ]);
  });

  it("moves on when the database refuses an account, so it can't block others", async () => {
    await run([{ open: true, known: null, trade: trade() }], true);
    expect(saves.at(-1)).toEqual({ looked: "v1", seen: [] });
  });

  it("saves a trade listed twice only once, and asks for nothing unknown", async () => {
    const t = { open: true, known: null, trade: trade() };
    await run([t, t, { open: false, known: null, trade: trade({ symbol: "x/../admin" }) }]);
    expect(saves[0].seen).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does nothing with the wrong secret", async () => {
    expect(await run([], false, "nope")).toEqual({ accounts: 0, seen: 0, judged: 0 });
    expect(saves).toHaveLength(0);
  });
});
