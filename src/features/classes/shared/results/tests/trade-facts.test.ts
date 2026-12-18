import { describe, expect, it } from "vitest";
import type { VelaBar } from "@/features/charting/bars";
import { exampleReplay } from "../../example/example-replay";
import { exampleClasses } from "../../example/example-class";
import type { StudentTrade } from "../../rules/trade-rules";
import { oneTrade } from "../one-trade";
import {
  dayWith,
  endedAt,
  furthest,
  lengthText,
  ruleRows,
  sessionText,
  tradeBefore,
} from "../trade-facts";

const NOW = Date.UTC(2026, 11, 18, 12);
const MINUTE = 60_000;
const groups = exampleClasses(NOW);

it("says a rule was kept exactly when the trade isn't marked for it", () => {
  for (const group of groups)
    for (const student of group.students)
      for (const { id } of student.trades) {
        const found = oneTrade(group, student.id, id, NOW);
        if (!found || found.running) continue;
        const closed = found.all.flatMap((f) =>
          f.running || f.task.id !== found.task.id ? [] : [f.trade],
        );
        const rows = ruleRows(found.trade, found.task, found.breaks, closed);
        const broken = rows.filter((r) => r.kept === false).map((r) => r.rule);
        expect(new Set(broken)).toEqual(new Set(found.breaks.filter((b) => b !== "record")));
        // The number it shows must be the number that broke the rule.
        const day = dayWith(closed, found.trade, found.task.timeZone);
        if (found.task.maxTradesPerDay !== null)
          expect(day.count > found.task.maxTradesPerDay).toBe(found.breaks.includes("tooMany"));
      }
});

it("never calls a daily rule kept while the trade runs", () => {
  const [group] = groups;
  const student = group.students.find((s) => s.open?.length)!;
  const found = oneTrade(group, student.id, student.open![0].id, NOW)!;
  const task = { ...found.task, maxTradesPerDay: 2, maxDailyLossPct: 3 };
  const rows = ruleRows(found.trade, task, [], []);
  expect(rows.filter((r) => r.kept === null).map((r) => r.rule)).toEqual(["tooMany", "dayLoss"]);
});

describe("how far it went", () => {
  const trade = {
    ...exampleReplay(groups[0].students[0].trades[0], NOW),
    side: "buy" as const,
    entry: 100,
    stop: 98,
    openedAt: 10 * MINUTE + 1,
    closedAt: 13 * MINUTE + 1,
    exits: [{ label: "Exit", at: 13 * MINUTE + 1, price: 101, won: true }],
  };
  const bar = (minute: number, low: number, high: number): VelaBar => ({
    time: minute * MINUTE,
    open: 100,
    high,
    low,
    close: 100,
    volume: 0,
  });
  it("leaves out candles that also hold prices from before or after the trade", () => {
    const bars = [bar(10, 50, 200), bar(11, 99, 103), bar(12, 99.5, 104), bar(13, 50, 200)];
    expect(furthest(trade, bars, MINUTE, NOW)).toEqual({ best: 2, worst: -0.5 });
  });
  it("doesn't guess without a stop or a whole candle", () => {
    expect(furthest(trade, [bar(10, 50, 200)], MINUTE, NOW)).toBeNull();
    expect(furthest({ ...trade, stop: null }, [bar(11, 99, 103)], MINUTE, NOW)).toBeNull();
  });
});

it("says how it ended", () => {
  const prices = { entry: 100, stop: 98, target: 104 };
  expect(endedAt({ ...prices, exit: 97.95 })).toBe("At the stop");
  expect(endedAt({ ...prices, exit: 104 })).toBe("At the target");
  expect(endedAt({ ...prices, exit: 101 })).toBe("Before stop or target");
  expect(endedAt({ entry: 100, stop: null, target: null, exit: 100 })).toBe("Closed by hand");
  expect(endedAt({ ...prices, exit: null })).toBeNull();
});

it("finds the trade just before, and how long they waited", () => {
  const t = (id: string, openedAt: number, closedAt: number) =>
    ({ id, openedAt, closedAt }) as StudentTrade;
  const now = t("3", 50, 60);
  const closed = [t("1", 0, 10), t("2", 20, 40), now, t("4", 41, 55)];
  expect(tradeBefore(closed, now)).toMatchObject({ trade: { id: "2" }, gapMs: 10 });
  expect(tradeBefore(closed, closed[0])).toBeNull();
});

it("puts times in words", () => {
  expect(sessionText(Date.UTC(2026, 11, 18, 15))).toBe("London and New York");
  expect(sessionText(Date.UTC(2026, 11, 18, 23))).toBe("Between sessions");
  expect(
    [45_000, 12 * MINUTE, 185 * MINUTE, 120 * MINUTE, 52 * 60 * MINUTE].map(lengthText),
  ).toEqual(["45 sec", "12 min", "3 h 5 min", "2 h", "2 days 4 h"]);
});
