import { describe, expect, it } from "vitest";
import { journalExport, TRADE_COLUMNS } from "./journal-export";
import type { ClosedTrade } from "@/features/trade/paper-engine";

const t = (id: string, pnl: number, closedAt: number): ClosedTrade => ({
  id,
  symbol: "BTCUSDT",
  side: "buy",
  size: 0.1,
  entry: 60_000,
  exit: 60_000 + pnl * 10,
  stopLoss: 59_000,
  openedAt: closedAt - 30 * 60_000,
  closedAt,
  reason: "take-profit",
  fees: 0,
  pnl,
});

describe("journal export", () => {
  it("has a row per trade, newest first, with the review beside it", () => {
    const doc = journalExport(
      "Main",
      [t("a", 50, 1_000_000), t("b", -100, 2_000_000)],
      {
        a: {
          reasons: ["Break of structure"],
          mistakes: [],
          management: "",
          note: "=bad",
          followedPlan: true,
        },
      },
      10_000,
      3_000_000,
    );
    const [trades, summary] = doc.tables;
    expect(trades.header).toHaveLength(TRADE_COLUMNS.length);
    expect(trades.rows[0][9]).toBe(-100);
    expect(trades.rows[1][2]).toBe("BTC/USD");
    expect(trades.rows[1][14]).toBe("Yes");
    expect(trades.rows[1].at(-1)).toBe("=bad"); // the writers make it plain text
    expect(trades.rows[0][10]).toBe(-1); // −$100 on $100 risk
    expect(summary.rows.find((r) => r[0] === "Win rate (%)")?.[1]).toBe(50);
  });

  it("works with no trades", () => {
    const doc = journalExport("Main", [], {}, 10_000, 0);
    expect(doc.tables[0].rows).toEqual([]);
  });
});
