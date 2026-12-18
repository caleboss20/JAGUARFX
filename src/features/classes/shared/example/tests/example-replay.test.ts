import { expect, it } from "vitest";
import { priceInR } from "@/features/journal/replay-trade";
import { resultR } from "../../rules/trade-rules";
import { exampleClasses } from "../example-class";
import { exampleReplay } from "../example-replay";

const NOW = Date.UTC(2026, 11, 18, 12);
const students = exampleClasses(NOW).flatMap((g) => g.students);

it("draws candles that agree with the result of every made-up trade", () => {
  const trades = students.flatMap((s) => s.trades);
  expect(trades.length).toBeGreaterThan(200);
  for (const t of trades) {
    const replay = exampleReplay(t, NOW);
    const { bars } = replay.madeUp!;
    const during = bars.filter((b) => b.time > t.openedAt && b.time <= t.closedAt);
    const worst = Math.min(
      ...during.slice(0, -1).map((b) => priceInR(replay, t.side === "buy" ? b.low : b.high)!),
    );
    const r = resultR(t)!;
    expect(priceInR(replay, replay.exits[0].price)).toBeCloseTo(r, 5);
    // A winner never touches its stop on the way.
    if (r > 0) expect(worst).toBeGreaterThan(-1);
    expect(bars.every((b, i) => i === 0 || b.time > bars[i - 1].time)).toBe(true);
    expect(bars.every((b) => b.low <= Math.min(b.open, b.close) && b.low > 0)).toBe(true);
    expect(bars.every((b) => b.high >= Math.max(b.open, b.close))).toBe(true);
  }
});

it("is the same on every visit, and a running trade ends now", () => {
  const [t] = students.flatMap((s) => s.open ?? []);
  const replay = exampleReplay(t, NOW);
  expect(exampleReplay(t, NOW)).toEqual(replay);
  expect(replay.closedAt).toBeNull();
  expect(replay.exits).toEqual([]);
  expect(replay.madeUp!.bars.at(-1)!.time).toBeLessThanOrEqual(NOW);
});
