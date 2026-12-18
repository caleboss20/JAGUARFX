import { describe, expect, it } from "vitest";
import { exampleClasses } from "../../example/example-class";
import { progressOf, type Student } from "../../rules/class-rules";
import type { OpenTrade } from "../../rules/trade-rules";
import { openNow } from "../open-now";

/** A Friday at noon in London, inside the example class's hours. */
const NOW = Date.UTC(2026, 11, 18, 12);
const [{ cls }] = exampleClasses(NOW);
const task = cls.assignments.find((a) => !a.chart)!;
const MINUTE = 60_000;

const running = (more: Partial<OpenTrade> = {}): OpenTrade => ({
  id: "t1",
  taskId: task.id,
  symbol: task.symbol,
  side: "buy",
  strategy: null,
  openedAt: NOW - MINUTE,
  riskPct: 1,
  reward: 2,
  ...more,
});
const student = (id: string, ...open: OpenTrade[]): Student => ({ id, name: id, trades: [], open });

describe("trades that are running now", () => {
  it("says a trade follows the rules, or which ones it breaks", () => {
    const students = [
      student("ama", running()),
      student("kojo", running({ riskPct: 2 })),
      student("efua", running({ riskPct: null })),
      student("yaw", running({ symbol: "BTCUSDT" })),
    ];
    const found = openNow([{ cls, students }], NOW);
    expect(Object.fromEntries(found.map((t) => [t.student.id, t.breaks]))).toEqual({
      ama: [],
      kojo: ["risk"],
      efua: ["noStop"],
      yaw: ["market"],
    });
  });

  it("puts a broken rule first, then the newest", () => {
    const students = [
      student("old", running({ openedAt: NOW - 9 * MINUTE })),
      student("new", running()),
      student("broke", running({ riskPct: 3, openedAt: NOW - 20 * MINUTE })),
    ];
    expect(openNow([{ cls, students }], NOW).map((t) => t.student.id)).toEqual([
      "broke",
      "new",
      "old",
    ]);
  });

  it("leaves out a trade for an assignment this device doesn't know", () => {
    expect(
      openNow([{ cls, students: [student("ama", running({ taskId: "gone" }))] }], NOW),
    ).toEqual([]);
  });

  it("never counts towards the assignment", () => {
    expect(progressOf(student("ama", running()), task, NOW).counted).toBe(0);
  });

  it("shows some in the example class at any hour, all inside its hours", () => {
    for (let hour = 0; hour < 24 * 7; hour += 5) {
      const now = NOW + hour * 60 * MINUTE;
      const found = openNow(exampleClasses(now), now);
      expect(found).toHaveLength(3);
      expect(found.flatMap((t) => t.breaks)).toEqual(["risk"]);
      expect(found.every((t) => t.trade.openedAt < now)).toBe(true);
    }
  });
});
