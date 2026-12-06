import { describe, expect, it } from "vitest";
import { presetById } from "./rules";
import { readiness, ruleFit, tryResults, type TryAccount } from "./readiness";

const t0 = Date.UTC(2026, 10, 1);
const acc = (tryNo: number, phase: number, extra: Partial<TryAccount> = {}): TryAccount => ({
  preset: "ftmo-2",
  size: 10_000,
  tryNo,
  phase,
  since: t0 + tryNo * 1e8 + phase,
  days: 4,
  ...extra,
});

describe("readiness", () => {
  it("counts passes in a row and the rule that fails most", () => {
    const list = [
      acc(1, 1, { failedAt: 1, failRule: "daily" }),
      acc(2, 1, { passedAt: 1 }),
      acc(2, 2, { failedAt: 1, failRule: "daily" }),
      acc(3, 1, { passedAt: 1 }),
      acc(3, 2, { passedAt: 1 }),
      acc(3, 0),
      acc(4, 1, { passedAt: 1 }),
      acc(4, 2, { passedAt: 1 }),
      acc(4, 0),
      acc(5, 1),
    ];
    const [r] = readiness(tryResults(list));
    expect(r.tries).toBe(5);
    expect(r.streak).toBe(2);
    expect(r.pct).toBe(67);
    expect(r.ready).toBe(false);
    expect(r.mostFail).toEqual({ rule: "daily", count: 2 });
  });
});

describe("rule fit", () => {
  const p = presetById("ftmo-2")!;
  const day = (d: number) => t0 + d * 86_400_000 + 3_600_000 * 10;
  it("fails on a day past the daily limit", () => {
    const f = ruleFit(p, 10_000, [
      { closedAt: day(1), pnl: -300 },
      { closedAt: day(1) + 1000, pnl: -250 },
    ]);
    expect(f.result).toBe("failed");
  });
  it("passes once the target and the minimum days are reached", () => {
    const trades = [1, 2, 3, 4].map((d) => ({ closedAt: day(d), pnl: 260 }));
    expect(ruleFit(p, 10_000, trades).result).toBe("passed");
  });
});
