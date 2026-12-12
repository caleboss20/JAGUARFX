import { describe, expect, it } from "vitest";
import type { MirrorTrade } from "./mirror";
import { curveVerdict, disciplineCurve, ruleBreaks } from "./discipline-curve";

const H = 3_600_000;
let n = 0;
/** A long BTC trade risking $10 (1R) unless changed. */
const trade = (p: Partial<MirrorTrade>): MirrorTrade => ({
  id: `t${++n}`,
  symbol: "BTCUSDT",
  side: "buy",
  entry: 100,
  exit: 100,
  stopLoss: 90,
  initialStopLoss: 90,
  size: 1,
  pnl: 0,
  openedAt: n * 10 * H,
  closedAt: n * 10 * H + H,
  reason: "manual",
  ...p,
});

describe("rules you broke", () => {
  it("sees revenge trades, widened stops and your own journal answers", () => {
    const loss = trade({ pnl: -10 });
    // Opened 5 minutes after the loss closed.
    const revenge = trade({ pnl: -10, openedAt: loss.closedAt + 5 * 60_000 });
    const wide = trade({ pnl: -25, stopLoss: 75 });
    const noPlan = trade({ pnl: 30 });
    const tagged = trade({ pnl: -5 });
    const clean = trade({ pnl: 20 });
    const b = ruleBreaks([loss, revenge, wide, noPlan, tagged, clean], {
      [noPlan.id]: { followedPlan: false },
      [tagged.id]: { mistakes: ["Entered too early"] },
      [clean.id]: { mistakes: ["None"] },
    });
    expect(b.get(revenge.id)).toEqual(["revenge"]);
    expect(b.get(wide.id)).toEqual(["stop"]);
    expect(b.get(noPlan.id)).toEqual(["plan"]);
    expect(b.get(tagged.id)).toEqual(["mistake"]);
    expect(b.has(clean.id)).toBe(false);
    expect(b.has(loss.id)).toBe(false);
  });

  it("far more risk than usual counts, once there's a usual to compare with", () => {
    const usual = Array.from({ length: 5 }, () => trade({ pnl: 5 }));
    const big = trade({ pnl: -50, size: 5 }); // risks $50, five times usual
    expect(ruleBreaks([...usual, big]).get(big.id)).toEqual(["size"]);
    expect(ruleBreaks([usual[0], big]).has(big.id)).toBe(false);
  });
});

describe("the two lines", () => {
  it("leaves rule-breaking trades out, and a widened stop loses only the planned 1R", () => {
    const win = trade({ pnl: 20 });
    const wide = trade({ pnl: -25, stopLoss: 75 });
    const broke = trade({ pnl: -40 });
    const c = disciplineCurve([win, wide, broke], { [broke.id]: { followedPlan: false } });
    expect(c.real).toBe(-45);
    expect(c.disciplined).toBe(10); // 20 - 10 (planned 1R) + 0
    expect(c.points.map((p) => p.disciplined)).toEqual([20, 10, 10]);
    expect(c.broken).toBe(2);
    expect(curveVerdict(c)).toMatch(/cost you \$55/);
    // Costs against keeping the rules: the stop beyond 1R ($15), the broken plan ($40).
    expect(c.byRule).toEqual([
      { rule: "plan", trades: 1, cost: 40 },
      { rule: "stop", trades: 1, cost: 15 },
    ]);
  });

  it("a rule-breaking win is left out too, and the verdict calls it luck", () => {
    const loss = trade({ pnl: -10 });
    const luckyWin = trade({ pnl: 80 });
    const c = disciplineCurve([loss, luckyWin], { [luckyWin.id]: { followedPlan: false } });
    expect(c.disciplined).toBe(-10);
    expect(curveVerdict(c)).toMatch(/luck, not an edge/);
  });

  it("the same lines when every rule was kept", () => {
    const c = disciplineCurve([trade({ pnl: 10 }), trade({ pnl: -10 })]);
    expect(c.real).toBe(c.disciplined);
    expect(curveVerdict(c)).toMatch(/kept your own rules/);
  });
});
