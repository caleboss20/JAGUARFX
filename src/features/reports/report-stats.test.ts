import { describe, expect, it } from "vitest";
import {
  excursionSummary,
  groupBy,
  heatmap,
  holdBucket,
  hourOf,
  insights,
  maxDrawdown,
  overview,
  afterWhat,
  plannedRrBucket,
  riskBuckets,
  streaks,
  tradeNumberOfDay,
  weekdayOf,
  type ReportTrade,
} from "./report-stats";

// Local times, so weekday/hour checks hold in any time zone.
const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime();

function trade(
  id: string,
  pnl: number,
  open: number,
  close: number,
  extra: Partial<ReportTrade> = {},
): ReportTrade {
  return {
    id,
    symbol: "EUR_USD",
    side: "buy",
    entry: 100,
    exit: 100 + pnl / 10,
    stopLoss: 95,
    size: 10,
    pnl,
    openedAt: open,
    closedAt: close,
    reason: "manual",
    ...extra,
  };
}

// Mon 2 Nov 2026 .. : +100, -50, -50, +200, -25
const T = [
  trade("a", 100, at(2, 9), at(2, 10), { fees: 2 }),
  trade("b", -50, at(2, 14), at(2, 15)),
  trade("c", -50, at(3, 9), at(3, 9) + 10 * 60_000),
  trade("d", 200, at(4, 9), at(6, 9), { side: "sell", symbol: "XAU_USD", swap: -3 }),
  trade("e", -25, at(5, 20), at(5, 21)),
];

describe("overview", () => {
  const o = overview(T, 1000);
  it("adds up the basics", () => {
    expect(o.trades).toBe(5);
    expect(o.wins).toBe(2);
    expect(o.winRate).toBe(40);
    expect(o.net).toBe(175);
    expect(o.grossProfit).toBe(300);
    expect(o.grossLoss).toBe(125);
    expect(o.profitFactor).toBeCloseTo(2.4);
    expect(o.avgWin).toBe(150);
    expect(o.avgLoss).toBeCloseTo(-41.67, 1);
    expect(o.payoff).toBeCloseTo(3.6);
    expect(o.expectancy).toBe(35);
    expect(o.best).toBe(200);
    expect(o.worst).toBe(-50);
    expect(o.costs).toBe(-5);
  });
  it("reads days", () => {
    expect(o.tradingDays).toBe(4);
    expect(o.greenDays).toBe(2); // 2 Nov nets +50, 6 Nov +200
  });
});

describe("streaks and drawdown", () => {
  it("finds the longest runs", () => {
    // Closing order: +100, -50, -50, -25 (5 Nov), +200 (6 Nov)
    expect(streaks(T)).toEqual({ maxWin: 1, maxLoss: 3 });
  });
  it("measures the deepest fall from a high", () => {
    // 1000 → 1100 (peak) → 1050 → 1000 → 975: down 125 (11.36%), then +200
    const dd = maxDrawdown(T, 1000);
    expect(dd.amount).toBe(125);
    expect(dd.pct).toBeCloseTo(11.36, 1);
  });
});

describe("slices", () => {
  it("groups by any key, with an order", () => {
    const g = groupBy(T, (t) => String(weekdayOf(t.openedAt)), undefined, ["0", "1", "2", "3"]);
    expect(g.map((x) => [x.key, x.trades, x.net])).toEqual([
      ["0", 2, 50],
      ["1", 1, -50],
      ["2", 1, 200],
      ["3", 1, -25],
    ]);
  });
  it("counts a trade in each of its keys", () => {
    const g = groupBy(T, (t) =>
      t.id === "b" ? ["FOMO", "Too big"] : t.id === "c" ? ["FOMO"] : null,
    );
    expect(g.find((x) => x.key === "FOMO")).toMatchObject({ trades: 2, net: -100 });
    expect(g.find((x) => x.key === "Too big")).toMatchObject({ trades: 1 });
  });
  it("buckets hold times", () => {
    expect(holdBucket(T[2])).toBe("b"); // 10 minutes
    expect(holdBucket(T[0])).toBe("c"); // 1 hour
    expect(holdBucket(T[3])).toBe("f"); // 2 days
  });
  it("fills the weekday x hour heatmap", () => {
    const h = heatmap(T);
    expect(h.cells[0][9]).toEqual({ trades: 1, net: 100 });
    expect(h.cells[0][14]).toEqual({ trades: 1, net: -50 });
    expect(h.maxAbs).toBe(200);
  });
});

describe("insights", () => {
  it("names the edge and the leak, only with enough trades", () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      trade(
        String(i),
        i < 10 ? 50 : -40,
        at(2 + (i % 5), i < 10 ? 9 : 15),
        at(2 + (i % 5), i < 10 ? 10 : 16),
      ),
    );
    const byHour = groupBy(
      many,
      (t) => String(new Date(t.openedAt).getHours()),
      (k) => `${k}:00`,
    );
    const out = insights([{ name: "at", groups: byHour }], many.length);
    expect(out[0]).toMatchObject({ tone: "good", title: "Your edge: at 9:00" });
    expect(out[1]).toMatchObject({ tone: "bad", title: "Your leak: at 15:00" });
    expect(
      insights([{ name: "at", groups: byHour.map((g) => ({ ...g, trades: 2 })) }], 20),
    ).toEqual([]);
  });
});

describe("big histories", () => {
  it("handles 20,000 trades quickly", () => {
    const big = Array.from({ length: 20_000 }, (_, i) =>
      trade(String(i), (i % 3) - 1, at(1 + (i % 28), i % 24), at(1 + (i % 28), i % 24) + 60_000),
    );
    const t0 = performance.now();
    overview(big, 10_000);
    groupBy(big, (t) => String(hourOf(t.openedAt)));
    heatmap(big);
    afterWhat(big);
    tradeNumberOfDay(big);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("habit slices", () => {
  it("numbers trades within their day", () => {
    const m = tradeNumberOfDay(T);
    expect(m.get("a")).toBe("1");
    expect(m.get("b")).toBe("2");
    expect(m.get("c")).toBe("1");
  });
  it("knows what came before each trade, including the revenge trade", () => {
    const fast = trade("f", -10, at(3, 9) + 15 * 60_000, at(3, 11)); // 5 min after c (a loss) closed
    const m = afterWhat([...T, fast]);
    expect(m.get("a")).toBe("first");
    expect(m.get("b")).toBe("win");
    expect(m.get("c")).toBe("loss");
    expect(m.get("f")).toBe("fast-loss");
  });
  it("buckets the risk taken against the balance at the time", () => {
    const m = riskBuckets(T, 1000, () => 15); // 1.5% of 1000, then of 1100...
    expect(m.get("a")).toBe("c");
    expect(riskBuckets(T, 1000, () => 40).get("a")).toBe("e");
  });
  it("buckets the planned reward : risk", () => {
    // Entry 100, stop 95 (risk 5): a target at 115 is 1:3, at 107 it is 1:1.4
    expect(plannedRrBucket({ ...T[0], takeProfit: 115 })).toBe("d");
    expect(plannedRrBucket({ ...T[0], takeProfit: 107 })).toBe("b");
    expect(plannedRrBucket(T[0])).toBeNull();
  });
});

describe("excursionSummary", () => {
  it("shows what winners left and how many losers were winning first", () => {
    const s = excursionSummary([
      { resultR: 1, bestR: 3, worstR: -0.5 },
      { resultR: 2, bestR: 2, worstR: -0.1 },
      { resultR: -1, bestR: 1.2, worstR: -1 },
      { resultR: -0.5, bestR: 0.2, worstR: -0.8 },
    ]);
    expect(s).toMatchObject({ winners: 2, winBest: 2.5, winTaken: 1.5, losers: 2, greenFirst: 1 });
    expect(s.winWorst).toBeCloseTo(-0.3);
    expect(s.lossWorst).toBeCloseTo(-0.9);
  });
});
