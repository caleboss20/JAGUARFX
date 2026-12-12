import { describe, expect, it } from "vitest";
import {
  DEFAULT_COLUMNS,
  DEFAULT_SORT,
  filterRows,
  nextSort,
  NO_FILTERS,
  readColumns,
  shownTotals,
  sortRows,
  toRows,
} from "./trade-table";
import type { ClosedTrade } from "@/features/trade/paper-engine";

const t = (
  id: string,
  symbol: string,
  pnl: number,
  closedAt: number,
  side: "buy" | "sell" = "buy",
): ClosedTrade => ({
  id,
  symbol,
  side,
  size: 1,
  entry: 100,
  exit: 100 + pnl,
  stopLoss: 90,
  openedAt: closedAt - 60_000,
  closedAt,
  reason: "manual",
  fees: 0,
  pnl,
});

const rows = toRows(
  [t("a", "BTCUSDT", 20, 1), t("b", "ETHUSDT", -10, 3, "sell"), t("c", "BTCUSDT", 5, 2)],
  {
    a: {
      reasons: ["Break of structure"],
      mistakes: [],
      management: "",
      note: "patient entry",
      setup: "A+",
    },
    b: { reasons: [], mistakes: ["FOMO"], management: "", note: "", setup: "C" },
  },
);

describe("trade table", () => {
  it("sorts newest first by default, and by any column", () => {
    expect(sortRows(rows, DEFAULT_SORT).map((r) => r.trade.id)).toEqual(["b", "c", "a"]);
    expect(sortRows(rows, { by: "result", dir: "desc" }).map((r) => r.trade.id)).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(sortRows(rows, { by: "setup", dir: "desc" }).map((r) => r.trade.id)[0]).toBe("a");
  });

  it("flips direction on a second click", () => {
    expect(nextSort(DEFAULT_SORT, "result")).toEqual({ by: "result", dir: "desc" });
    expect(nextSort({ by: "result", dir: "desc" }, "result").dir).toBe("asc");
  });

  it("filters by market, side, outcome, setup and search words", () => {
    expect(filterRows(rows, { ...NO_FILTERS, market: "BTCUSDT" })).toHaveLength(2);
    expect(filterRows(rows, { ...NO_FILTERS, side: "sell" })).toHaveLength(1);
    expect(filterRows(rows, { ...NO_FILTERS, outcome: "loss" })[0].trade.id).toBe("b");
    expect(filterRows(rows, { ...NO_FILTERS, setup: "none" })[0].trade.id).toBe("c");
    expect(filterRows(rows, { ...NO_FILTERS, search: "fomo" })[0].trade.id).toBe("b");
    expect(filterRows(rows, { ...NO_FILTERS, search: "PATIENT" })[0].trade.id).toBe("a");
  });

  it("reads saved columns safely", () => {
    expect(readColumns("")).toEqual(DEFAULT_COLUMNS);
    expect(readColumns("result,nonsense,result")).toEqual(["date", "result"]);
  });

  it("totals what's shown", () => {
    const s = shownTotals(rows);
    expect(s.trades).toBe(3);
    expect(s.pnl).toBe(15);
    expect(Math.round(s.winRate)).toBe(67);
  });
});

describe("damaged saved reviews", () => {
  it("are cleaned instead of breaking the journal", async () => {
    const { cleanReviews, reviewProgress } = await import("./journal-store");
    const clean = cleanReviews({
      t2: { reasons: "junk", mistakes: null, note: 5, setup: "Z" },
      t3: "x",
    });
    expect(clean.t2).toMatchObject({ reasons: [], mistakes: [], note: "", setup: undefined });
    expect(reviewProgress(clean.t3).done).toBe(0);
    expect(cleanReviews([1, 2])).toEqual({});
  });
});
