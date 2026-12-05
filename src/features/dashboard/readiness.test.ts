import { describe, expect, it } from "vitest";
import type { TradeCheck } from "./jaguar-score";
import { disciplineRun, readiness } from "./readiness";

const DAY = 86_400_000;
const NOW = 200 * DAY;
const check = (i: number, pnl: number, issues = 0, widened = false): TradeCheck =>
  ({
    trade: {
      id: `t${i}`,
      side: "buy",
      entry: 100,
      stopLoss: widened ? 80 : 90,
      initialStopLoss: 90,
      pnl,
      openedAt: NOW - 100 * DAY + i * DAY,
      closedAt: NOW - 100 * DAY + i * DAY + 1000,
    },
    issues: Array.from({ length: issues }, () => ({ id: "rr", level: "warn", text: "" })),
  }) as unknown as TradeCheck;

describe("disciplineRun", () => {
  it("counts clean trades in a row; a broken rule or a stop moved further resets it", () => {
    expect(disciplineRun([check(0, 1), check(1, 1, 1), check(2, 1), check(3, 1)])).toEqual({
      current: 2,
      best: 2,
    });
    expect(disciplineRun([check(0, 1), check(1, -1, 0, true)]).current).toBe(0);
  });
});

describe("readiness", () => {
  const base = { startingBalance: 10_000, graduated: true, wildRunning: false, now: NOW };

  it("passes a steady, disciplined record", () => {
    const checks = Array.from({ length: 60 }, (_, i) => check(i, i % 3 === 0 ? -50 : 60));
    const r = readiness({ ...base, checks });
    expect(r.items.filter((i) => !i.ok).map((i) => i.id)).toEqual([]);
    expect(r.verdict).toBe("ready");
  });

  it("is honest about a short, lucky record", () => {
    const checks = [check(95, -50), check(96, 2000), check(97, -50)];
    const r = readiness({ ...base, checks, graduated: false });
    const failed = r.items.filter((i) => !i.ok).map((i) => i.id);
    expect(failed).toEqual(["practice", "pressure", "rules", "edge", "luck"]);
    expect(r.verdict).toBe("not-yet");
    expect(r.items.find((i) => i.id === "practice")?.how).toMatch(/50 trades/);
  });
});
