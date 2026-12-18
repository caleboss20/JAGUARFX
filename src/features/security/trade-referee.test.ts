import { describe, expect, it } from "vitest";
import {
  checkBalance,
  checkResult,
  checkTrade,
  insideMinute,
  readAccountForReferee,
  refereeReport,
} from "./trade-referee";
import type { ClosedTrade, PaperState } from "@/features/trade/paper-engine";

const trade = (over: Partial<ClosedTrade> = {}): ClosedTrade => ({
  id: "t1",
  symbol: "BTCUSDT",
  side: "buy",
  size: 0.1,
  entry: 60_000,
  exit: 61_000,
  stopLoss: 59_000,
  openedAt: 1_700_000_000_000,
  closedAt: 1_700_000_600_000,
  reason: "manual",
  fees: 2,
  pnl: 98, // (61000 - 60000) × 0.1 − 2
  ...over,
});

const state = (closed: ClosedTrade[], balance: number): PaperState => ({
  startingBalance: 10_000,
  balance,
  positions: [],
  pending: [],
  closed,
});
const noFee = () => 0;

describe("the referee", () => {
  it("accepts a price inside the minute, with room for the spread", () => {
    expect(insideMinute(100, { low: 99, high: 101 })).toBe(true);
    expect(insideMinute(101.2, { low: 99, high: 101 })).toBe(true);
    expect(insideMinute(110, { low: 99, high: 101 })).toBe(false);
    expect(insideMinute(NaN, { low: 99, high: 101 })).toBe(false);
  });

  it("checks a result against its entry, exit and size", () => {
    expect(checkResult(trade()).result).toBe("ok");
    expect(checkResult(trade({ pnl: 5_000 })).result).toBe("wrong");
    expect(checkResult(trade({ fees: -50, pnl: 150 })).result).toBe("wrong");
  });

  it("leaves what it can't check unchecked instead of guessing", () => {
    expect(checkResult(trade({ symbol: "GBP_JPY" })).result).toBe("unchecked");
    expect(checkResult(trade({ imported: { from: "x", rawSymbol: "BTC" } })).result).toBe(
      "unchecked",
    );
  });

  it("refuses an overnight fee that pays you", () => {
    expect(checkResult(trade({ swap: -3, pnl: 95 })).result).toBe("ok");
    expect(checkResult(trade({ swap: 5_000, pnl: 5_098 })).result).toBe("wrong");
  });

  it("checks a trade closed in parts at each part's own price, not the average", () => {
    // Half at 61,000, the rest at 63,000: the average, 62,000, never traded in that minute.
    const t = trade({
      exit: 62_000,
      pnl: 198,
      parts: [
        {
          price: 61_000,
          share: 0.5,
          done: { at: 1_700_000_300_000, price: 61_000, size: 0.05, pnl: 49, fee: 1 },
        },
      ],
    });
    expect(checkResult(t).result).toBe("ok");
    expect(checkResult({ ...t, pnl: 900 }).result).toBe("wrong");
    const entry = { low: 59_990, high: 60_010 };
    const exits = [
      { low: 60_950, high: 61_050 },
      { low: 62_950, high: 63_050 },
    ];
    expect(checkTrade(t, { entry, exits }).prices).toBe("ok");
    expect(checkTrade(t, { entry, exits: [exits[0], undefined] }).prices).toBe("unchecked");
    expect(checkTrade(t, { entry, exits: [exits[1], exits[0]] }).prices).toBe("wrong");
    expect(checkResult({ ...t, parts: "x" as never }).result).toBe("unchecked");
  });

  it("adds the balance up, and catches a balance edited by hand", () => {
    expect(checkBalance(state([trade()], 10_098), noFee).balance).toBe("ok");
    expect(checkBalance(state([trade()], 50_000), noFee).balance).toBe("wrong");
    const many = Array.from({ length: 500 }, (_, i) => trade({ id: `t${i}` }));
    expect(checkBalance(state(many, 1), noFee).balance).toBe("unchecked");
  });

  it("counts the opening fee of trades still open", () => {
    const s: PaperState = {
      ...state([], 9_995),
      positions: [
        {
          id: "p",
          symbol: "BTCUSDT",
          side: "buy",
          size: 0.1,
          entry: 60_000,
          stopLoss: 0,
          openedAt: 1,
        },
      ],
    };
    expect(checkBalance(s, () => 5).balance).toBe("ok");
  });

  it("flags an exit the market never reached", () => {
    const t = trade();
    const minutes = new Map([
      [t.id, { entry: { low: 59_990, high: 60_010 }, exits: [{ low: 59_000, high: 59_100 }] }],
    ]);
    const r = refereeReport(state([t], 10_098), [t], minutes, noFee);
    expect(r.trades[0].prices).toBe("wrong");
    expect(r.clean).toBe(false);
  });

  it("passes an honest record, with old trades marked unchecked", () => {
    const t = trade();
    const r = refereeReport(state([t], 10_098), [t], new Map(), noFee);
    expect(r.trades[0].prices).toBe("unchecked");
    expect(r.clean).toBe(true);
  });
});

describe("reading a saved account for the referee", () => {
  it("refuses damaged data instead of checking it as zero", () => {
    expect(readAccountForReferee("not json")).toBeNull();
    expect(readAccountForReferee('{"balance":"lots"}')).toBeNull();
  });
  it("keeps readable trades and drops damaged ones", () => {
    const s = readAccountForReferee(
      JSON.stringify({
        startingBalance: 10_000,
        balance: 10_098,
        closed: [trade(), { id: "x" }, 5],
      }),
    );
    expect(s?.closed).toHaveLength(1);
    expect(checkBalance(s!, noFee).balance).toBe("ok");
  });
  it("treats unreadable fees as wrong, not free", () => {
    const s = readAccountForReferee(
      JSON.stringify({ startingBalance: 1, balance: 1, closed: [{ ...trade(), fees: "0" }] }),
    );
    expect(checkResult(s!.closed[0]).result).toBe("wrong");
  });
});
