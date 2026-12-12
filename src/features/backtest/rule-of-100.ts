/**
 * The rule of 100: test a setup over 100 trades before you trust it, then
 * judge it on win rate, expectancy and drawdown (Backtesting page, "Proof").
 * Pure functions, tested in rule-of-100.test.ts.
 *
 * Results are in R (what was risked per trade), so backtests with different
 * balances add up fairly. The verdict is honest about chance: a setup only
 * "has an edge" when even a cautious reading of its average R (the 95% lower
 * bound) is above zero, and "has no edge" when even a hopeful reading is
 * below zero. In between, it's not proven yet, however good it looks.
 */
import { isMistake, type BtTrade } from "./backtest-engine";

/** Trades a setup needs before it's judged. */
export const RULE_OF = 100;
/** z for a 95% two-sided range. */
const Z95 = 1.96;

export type Verdict = "testing" | "edge" | "no-edge" | "unproven";

export type SetupProof = {
  setup: string;
  trades: number;
  /** 0 to 1 of the way to RULE_OF trades. */
  progress: number;
  /** Share of trades that made money, 0 to 1. */
  winRate: number;
  /** Average result per trade in R (expectancy). */
  expectancyR: number;
  /** The 95% range for the real expectancy, given this many trades. */
  low: number;
  high: number;
  /** Biggest fall from a high point of the running total, in R. */
  maxDrawdownR: number;
  longestLosingRun: number;
  /** Running total of R after each trade (for the curve). */
  curve: number[];
  verdict: Verdict;
};

type ProofTrade = Pick<BtTrade, "r" | "pnl" | "tags" | "closedAt">;

/** The proof for one setup's trades. */
export function proveSetup(setup: string, trades: ProofTrade[]): SetupProof {
  const sorted = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const n = sorted.length;
  const rs = sorted.map((t) => t.r);
  const mean = n ? rs.reduce((s, r) => s + r, 0) / n : 0;
  const variance = n > 1 ? rs.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1) : 0;
  const margin = n > 1 ? (Z95 * Math.sqrt(variance)) / Math.sqrt(n) : Infinity;
  const curve: number[] = [];
  let total = 0;
  let peak = 0;
  let maxDd = 0;
  let run = 0;
  let longest = 0;
  for (const r of rs) {
    total += r;
    curve.push(total);
    peak = Math.max(peak, total);
    maxDd = Math.max(maxDd, peak - total);
    run = r < 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const low = mean - margin;
  const high = mean + margin;
  const verdict: Verdict =
    n < RULE_OF ? "testing" : low > 0 ? "edge" : high < 0 ? "no-edge" : "unproven";
  return {
    setup,
    trades: n,
    progress: Math.min(1, n / RULE_OF),
    winRate: n ? sorted.filter((t) => t.pnl > 0).length / n : 0,
    expectancyR: mean,
    low,
    high,
    maxDrawdownR: maxDd,
    longestLosingRun: longest,
    curve,
    verdict,
  };
}

/** One proof per setup tag across every backtest, most tested first (mistake tags left out). */
export function setupProofs(trades: ProofTrade[]): SetupProof[] {
  const by = new Map<string, ProofTrade[]>();
  for (const t of trades)
    for (const tag of new Set(t.tags ?? []))
      if (!isMistake(tag)) by.set(tag, [...(by.get(tag) ?? []), t]);
  return [...by]
    .map(([setup, ts]) => proveSetup(setup, ts))
    .sort((a, b) => b.trades - a.trades || a.setup.localeCompare(b.setup));
}

/** An amount in R, signed, with two decimals ("+0.30R"); a value that rounds to zero is "0.00R", never "-0.00R". */
export function formatR(n: number): string {
  const v = Math.round(n * 100) / 100;
  if (v === 0) return "0.00R";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}R`;
}
const r = formatR;

/** The verdict in plain words. */
export function proofLine(p: SetupProof): string {
  switch (p.verdict) {
    case "testing":
      return `${p.trades} of ${RULE_OF} trades. Keep testing before you judge it: ${RULE_OF - p.trades} to go.`;
    case "edge":
      return `Proven over ${p.trades} trades: it makes about ${r(p.expectancyR)} a trade, and even the cautious reading is ${r(p.low)}. Expect losing runs of ${p.longestLosingRun} and drops of ${p.maxDrawdownR.toFixed(1)}R on the way.`;
    case "no-edge":
      return `Over ${p.trades} trades it loses about ${r(p.expectancyR)} a trade, and even the hopeful reading is ${r(p.high)}. Change the setup or drop it.`;
    case "unproven":
      return `After ${p.trades} trades it averages ${r(p.expectancyR)}, but the real figure could be anywhere from ${r(p.low)} to ${r(p.high)}. Not proven yet: test more, or tighten the rules.`;
  }
}
