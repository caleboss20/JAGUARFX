import { describe, expect, it } from "vitest";
import type { Assignment } from "../../rules/class-rules";
import { exampleClasses } from "../../example/example-class";
import type { ClassGroup } from "../mentor-dashboard";
import {
  NO_STRATEGY,
  performanceOf,
  strategiesUsed,
  studentLevels,
  type Filter,
} from "../performance";
import type { StudentTrade } from "../../rules/trade-rules";

const DAY = 86_400_000;
const now = Date.parse("2026-12-18T12:00Z"); // a Friday
const ALL: Filter = { studentId: null, strategy: null, days: null };

const [example] = exampleClasses(now);
const trade = (daysAgo: number, o: Partial<StudentTrade> = {}): StudentTrade => ({
  id: String(daysAgo),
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
/** An assignment that only limits risk. */
const task = (maxRiskPct: number, fromDaysAgo: number, toDaysAgo: number): Assignment => ({
  ...example.cls.assignments[0],
  symbol: "any",
  maxRiskPct,
  needStop: false,
  maxTradesPerDay: null,
  hours: null,
  startsAt: now - fromDaysAgo * DAY,
  dueAt: now - toDaysAgo * DAY,
});
const group = (assignments: Assignment[], ...trades: StudentTrade[]): ClassGroup => ({
  cls: { ...example.cls, assignments },
  students: [{ id: "a", name: "A", trades }],
});
const look = (g: ClassGroup, filter: Partial<Filter> = {}) =>
  performanceOf([g], { ...ALL, ...filter }, now, "UTC");

describe("which rules judge a trade", () => {
  it("uses the assignment it was made for, not today's", () => {
    const g = group(
      [task(1, 10, 0), task(3, 30, 11)],
      trade(5, { riskPct: 2 }),
      trade(20, { riskPct: 2 }),
    );
    expect(look(g).all).toMatchObject({ trades: 2, kept: 1 });
  });
  it("counts a trade once when two assignments overlap, by the newer one", () => {
    const g = group([task(1, 10, 0), task(3, 30, 0)], trade(5, { riskPct: 2 }));
    expect(look(g).all).toMatchObject({ trades: 1, kept: 0 });
  });
  it("leaves out answers on a past chart, for figures and for levels", () => {
    const [full] = exampleClasses(now);
    const unanswered = {
      ...full,
      students: full.students.map((s) => ({ ...s, answers: [] })),
    };
    expect(full.students.some((s) => s.answers?.some((a) => a.trade))).toBe(true);
    expect(look(full)).toMatchObject({ all: look(unanswered).all });
    expect(studentLevels(full, now)).toEqual(studentLevels(unanswered, now));
  });
  it("leaves out trades made outside any assignment", () => {
    expect(look(group([task(1, 10, 5)], trade(2), trade(20))).all.trades).toBe(0);
  });
});

describe("the figures", () => {
  const g = group(
    [task(1, 100, 0)],
    trade(3, { strategy: "Breakout", resultPct: 2 }),
    trade(12, { strategy: "Breakout", resultPct: -1 }),
    trade(40, { riskPct: null, reward: null, resultPct: -1 }),
  );
  it("average in R only the trades with a stop", () => {
    expect(look(g).all).toEqual({ trades: 3, wins: 1, kept: 3, averageR: 0.5 });
    expect(look(g, { strategy: NO_STRATEGY }).all.averageR).toBeNull();
  });
  it("narrow by time, strategy and student", () => {
    expect(look(g, { days: 30 }).all.trades).toBe(2);
    expect(look(g, { strategy: "Breakout" }).all.trades).toBe(2);
    expect(look(g, { studentId: "nobody" })).toMatchObject({ periods: [], students: [] });
    expect(strategiesUsed([g])).toEqual(["Breakout", NO_STRATEGY]);
  });
  it("show every week, the quiet ones too, with a running total", () => {
    const { by, periods } = look(g, { days: 30 });
    expect(by).toBe("week");
    expect(periods.map(({ trades, ...p }) => ({ ...p, trades: trades.length }))).toEqual([
      { from: "2026-11-30", clean: 1, broken: 0, runningR: -1, trades: 1 },
      { from: "2026-12-07", clean: 0, broken: 0, runningR: -1, trades: 0 },
      { from: "2026-12-14", clean: 1, broken: 0, runningR: 1, trades: 1 },
    ]);
    // Each bar carries its own trades, so it can list them when pressed.
    expect(periods[0].trades[0].trade.closedAt).toBeLessThan(Date.parse(periods[1].from));
  });
  it("show the newest days when the mentor asks for days, and still count every trade", () => {
    const { by, periods, hidden } = look(g, { by: "day" });
    expect(by).toBe("day");
    expect(periods).toHaveLength(31);
    expect(periods.at(-1)!.from).toBe("2026-12-18");
    // The first trade was 40 days ago: 41 days with today.
    expect(hidden).toBe(10);
    expect(periods.filter((p) => p.clean).length).toBe(2);
    expect(periods.at(-1)!.runningR).toBe(1);
    expect(look(g, { by: "month" }).periods.map((p) => p.from)).toEqual([
      "2026-11-01",
      "2026-12-01",
    ]);
  });
  it("turn to months when there are too many weeks", () => {
    const long = look(group([task(1, 400, 0)], trade(200), trade(1)));
    expect(long.by).toBe("month");
    expect(long.periods.map((p) => p.from)).toEqual([
      "2026-06-01",
      "2026-07-01",
      "2026-08-01",
      "2026-09-01",
      "2026-10-01",
      "2026-11-01",
      "2026-12-01",
    ]);
  });
});

describe("getting better or slipping", () => {
  const change = (risks: number[]) =>
    look(group([task(1, 100, 0)], ...risks.map((riskPct, i) => trade(50 - i, { riskPct }))))
      .students[0].change;
  it("compares the later half with the earlier half", () => {
    expect(change([2, 2, 2, 1, 1, 1, 1, 1, 1, 1])).toBe("better");
    expect(change([1, 1, 1, 1, 1, 2, 2, 1, 1, 1])).toBe("slipping");
    expect(change([1, 1, 1, 1, 2, 2, 1, 1, 1, 1])).toBe("steady");
  });
  it("doesn't judge a student on a few trades", () => expect(change([2, 2, 1, 1])).toBe("tooFew"));
});

it("tells the example's stories, the same on every visit", () => {
  const groups = exampleClasses(now);
  const p = performanceOf(groups, ALL, now, "UTC");
  const of = (name: string) => p.students.find((s) => s.student.name === name)?.change;
  expect([of("Ama Serwaa"), of("Kwame Boateng")]).toEqual(["better", "slipping"]);
  expect(p.periods.at(-1)?.runningR).toBeCloseTo((p.all.averageR ?? 0) * p.all.trades);
  expect(performanceOf(exampleClasses(now), ALL, now, "UTC").all).toEqual(p.all);
});
