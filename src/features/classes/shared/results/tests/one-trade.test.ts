import { expect, it } from "vitest";
import { exampleClasses } from "../../example/example-class";
import type { StudentTrade } from "../../rules/trade-rules";
import { oneTrade, replayOfClassTrade } from "../one-trade";

const NOW = Date.UTC(2026, 11, 18, 12);
const [group] = exampleClasses(NOW);

it("walks from a student's first trade to the one running now, missing none", () => {
  const student = group.students.find((s) => s.open?.length)!;
  let found = oneTrade(group, student.id, student.open![0].id, NOW)!;
  expect(found.running).toBe(true);
  expect(found.later).toBeUndefined();
  let steps = 1;
  while (found.earlier) {
    const before = found;
    found = oneTrade(group, student.id, found.earlier, NOW)!;
    expect(found.later).toBe(before.trade.id);
    expect(found.trade.openedAt).toBeLessThanOrEqual(before.trade.openedAt);
    steps += 1;
  }
  expect(steps).toBe(found.count);
  expect(found.place).toBe(1);
});

it("finds nothing for an old link, or a trade of someone else", () => {
  const [one, other] = group.students;
  expect(oneTrade(group, "gone", one.trades[0].id, NOW)).toBeNull();
  expect(oneTrade(group, other.id, one.trades[0].id, NOW)).toBeNull();
});

it("draws a real trade from its own prices, and nothing without them", () => {
  const trade: StudentTrade = {
    ...group.students[0].trades[0],
    side: "buy",
    resultPct: -1,
    prices: { entry: 100, stop: 98, target: null, exit: 98 },
  };
  expect(replayOfClassTrade(trade)).toMatchObject({
    entry: 100,
    stop: 98,
    target: null,
    exits: [{ price: 98, won: false }],
  });
  expect(replayOfClassTrade({ ...trade, prices: undefined })).toBeNull();
});
