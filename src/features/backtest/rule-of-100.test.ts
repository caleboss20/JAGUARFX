import { describe, expect, it } from "vitest";
import { formatR, proofLine, proveSetup, RULE_OF, setupProofs } from "./rule-of-100";

/** `n` trades repeating the pattern of results (in R), tagged with a setup. */
const trades = (n: number, pattern: number[], tags = ["Breakout"]) =>
  Array.from({ length: n }, (_, i) => {
    const r = pattern[i % pattern.length];
    return { r, pnl: r * 10, tags, closedAt: i };
  });

describe("the rule of 100", () => {
  it("keeps testing until 100 trades", () => {
    const p = proveSetup("Breakout", trades(40, [2, -1]));
    expect(p.verdict).toBe("testing");
    expect(p.progress).toBeCloseTo(0.4);
    expect(proofLine(p)).toMatch(/40 of 100 trades.*60 to go/);
  });

  it("calls an edge only when even the cautious reading is above zero", () => {
    // Win 2R, lose 1R, half the time: +0.5R a trade.
    const p = proveSetup("Breakout", trades(RULE_OF, [2, -1]));
    expect(p.expectancyR).toBeCloseTo(0.5);
    expect(p.low).toBeGreaterThan(0);
    expect(p.verdict).toBe("edge");
    expect(p.winRate).toBeCloseTo(0.5);
    expect(proofLine(p)).toMatch(/Proven over 100 trades/);
  });

  it("a small average over noisy results is not proven", () => {
    // +0.05R a trade on average, with big swings.
    const p = proveSetup("Range", trades(RULE_OF, [3.05, -2.95]));
    expect(p.verdict).toBe("unproven");
    expect(proofLine(p)).toMatch(/Not proven yet/);
  });

  it("a losing setup is called what it is", () => {
    const p = proveSetup("News", trades(RULE_OF, [1, -1, -1]));
    expect(p.verdict).toBe("no-edge");
  });

  it("measures drawdown and losing runs in R", () => {
    const p = proveSetup("X", trades(6, [2, -1, -1, -1, 3, 1]));
    expect(p.maxDrawdownR).toBe(3);
    expect(p.longestLosingRun).toBe(3);
    expect(p.curve).toEqual([2, 1, 0, -1, 2, 3]);
  });

  it("groups by setup, leaving mistake tags out", () => {
    const all = [...trades(5, [1], ["Breakout", "Chased price"]), ...trades(2, [1], ["Pullback"])];
    expect(setupProofs(all).map((p) => [p.setup, p.trades])).toEqual([
      ["Breakout", 5],
      ["Pullback", 2],
    ]);
  });
});

it("never prints minus zero", () => {
  expect(formatR(-0.001)).toBe("0.00R");
  expect(formatR(0.3)).toBe("+0.30R");
  expect(formatR(-1.234)).toBe("-1.23R");
});
