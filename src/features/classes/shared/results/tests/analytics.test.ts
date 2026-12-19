import { describe, expect, it } from "vitest";
import type { Assignment } from "../../rules/class-rules";
import { exampleClasses } from "../../example/example-class";
import type { StudentTrade } from "../../rules/trade-rules";
import type { ClassGroup } from "../mentor-dashboard";
import type { Filter } from "../performance";
import { analyticsOf, csvCell, isThin, rate, tableCsv } from "../analytics";

const DAY = 86_400_000;
const now = Date.parse("2026-12-18T12:00Z"); // a Friday
const ALL: Filter = { studentId: null, strategy: null, days: null };
const [example] = exampleClasses(now);

const trade = (id: string, daysAgo: number, o: Partial<StudentTrade> = {}): StudentTrade => ({
  id,
  symbol: "EUR_USD",
  side: "buy",
  strategy: null,
  riskPct: 1,
  reward: 2,
  resultPct: 1,
  openedAt: now - daysAgo * DAY,
  closedAt: now - daysAgo * DAY,
  ...o,
});
/** One long assignment that only limits risk to 1%. */
const task: Assignment = {
  ...example.cls.assignments[0],
  symbol: "any",
  maxRiskPct: 1,
  needStop: false,
  maxTradesPerDay: null,
  hours: null,
  startsAt: now - 100 * DAY,
  dueAt: now + DAY,
};
const group = (students: { id: string; name: string; trades: StudentTrade[] }[]): ClassGroup => ({
  cls: { ...example.cls, assignments: [task] },
  students,
});

describe("analytics", () => {
  const g = group([
    {
      id: "a",
      name: "Ama",
      trades: [
        trade("a1", 3, { resultPct: 2 }),
        trade("a2", 4, { riskPct: 3, resultPct: -1 }), // broke the risk rule
        trade("a3", 10, { symbol: "BTCUSDT", resultPct: -1 }), // the week before
      ],
    },
    { id: "k", name: "Kofi", trades: [trade("k1", 12, { riskPct: 5 })] },
  ]);

  it("compares the period shown with the same length of time before it", () => {
    const a = analyticsOf([g], { ...ALL, days: 7 }, now);
    expect(a.now).toMatchObject({ trades: 2, kept: 1 });
    expect(a.before).toMatchObject({ trades: 2, kept: 1 });
    expect(a.active).toEqual({ now: 1, before: 2 });
  });

  it("has nothing to compare with for all time", () => {
    const a = analyticsOf([g], ALL, now);
    expect(a.before).toBeNull();
    expect(a.active.before).toBeNull();
  });

  it("counts each broken rule, the most first, and splits by market and weekday", () => {
    const a = analyticsOf([g], ALL, now);
    expect(a.broken).toEqual([{ kind: "risk", name: "Risked too much", count: 2 }]);
    expect(a.byMarket.map((s) => [s.name, s.trades])).toEqual([
      ["EUR/USD", 3],
      ["BTC/USD", 1],
    ]);
    // 3 and 10 days before Friday 18 Dec are both Tuesdays.
    expect(a.byWeekday.find((s) => s.name === "Tuesday")?.trades).toBe(2);
    expect(a.byWeekday.find((s) => s.name === "Monday")?.trades).toBe(1);
  });

  it("gives every student a row, the quiet ones too, with their last trade ever", () => {
    const a = analyticsOf([g], { ...ALL, days: 7 }, now);
    const kofi = a.table.find((r) => r.student.id === "k")!;
    expect(kofi.stats.trades).toBe(0);
    expect(kofi.keptBefore).toBe(0);
    expect(kofi.lastActive).toBe(now - 12 * DAY);
    expect(a.table[0].student.id).toBe("a");
  });

  it("narrows to one student", () => {
    const a = analyticsOf([g], { ...ALL, studentId: "k" }, now);
    expect(a.table.map((r) => r.student.id)).toEqual(["k"]);
    expect(a.now.trades).toBe(1);
  });
});

describe("small helpers", () => {
  it("flags thin numbers and rounds rates, with no rate from nothing", () => {
    expect(isThin(9)).toBe(true);
    expect(isThin(10)).toBe(false);
    expect(rate(1, 3)).toBe(33);
    expect(rate(0, 0)).toBeNull();
  });
});

describe("the spreadsheet file", () => {
  it("never lets a cell run as a formula when it is opened", () => {
    for (const evil of ['=HYPERLINK("x")', "+1+1", "-2", "@SUM(A1)"])
      expect(csvCell(evil).replace(/^"/, "").startsWith("'")).toBe(true);
    // Numbers stay numbers, negative ones included.
    expect(csvCell(-1.5)).toBe("-1.5");
  });
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell('Ama, "the quick"')).toBe('"Ama, ""the quick"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
  });
  it("has a header and one line per student", () => {
    const g = group([{ id: "a", name: "Ama", trades: [trade("1", 1)] }]);
    const csv = tableCsv(analyticsOf([g], ALL, now).table, "UTC");
    const [head, row] = csv.split("\r\n");
    expect(head.startsWith("Student,Class,Trades")).toBe(true);
    expect(row.startsWith("Ama,")).toBe(true);
    expect(row.endsWith(",2026-12-17")).toBe(true);
  });
});
