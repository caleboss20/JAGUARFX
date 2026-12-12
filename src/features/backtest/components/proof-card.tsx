"use client";
/**
 * Proof that a strategy works (rule-of-100.ts): each setup you've tested,
 * its way to 100 trades, then win rate, expectancy, drawdown and an honest
 * verdict, with its running total in R as a small curve. Untagged trades are
 * judged together. No icons; green and red only for results.
 */
import { cn } from "@/lib/utils";
import type { BtTrade } from "../backtest-engine";
import {
  formatR,
  proofLine,
  proveSetup,
  RULE_OF,
  setupProofs,
  type SetupProof,
} from "../rule-of-100";

const VERDICT_WORDS: Record<SetupProof["verdict"], string> = {
  testing: "Testing",
  edge: "Has an edge",
  "no-edge": "No edge",
  unproven: "Not proven yet",
};

/** The curve's drawing area in SVG units. */
const W = 160;
const H = 40;

function Curve({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const all = [0, ...points];
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 1;
  const x = (i: number) => (i / points.length) * W;
  const y = (v: number) => H - ((v - lo) / span) * H;
  const d = [`M0,${y(0)}`, ...points.map((v, i) => `L${x(i + 1)},${y(v)}`)].join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-10 w-40 shrink-0" aria-hidden>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-border" strokeDasharray="3 3" />
      <path d={d} fill="none" className="stroke-foreground" strokeWidth={1.5} />
    </svg>
  );
}

export function ProofCard({ trades }: { trades: BtTrade[] }) {
  if (!trades.length) return null;
  const tagged = setupProofs(trades);
  const proofs = tagged.length ? tagged : [proveSetup("All your backtest trades", trades)];

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <h2 className="font-semibold">Proof: the rule of {RULE_OF}</h2>
      <p className="text-muted mt-1 max-w-3xl text-sm">
        Test a setup over {RULE_OF} trades before you trust it. Then judge it on three numbers: how
        often it wins, what it makes per trade on average (expectancy), and the worst drop on the
        way (drawdown). Tag your trades with a setup to see each one on its own.
      </p>
      <ul className="divide-border/70 mt-4 divide-y">
        {proofs.map((p) => (
          <li key={p.setup} className="py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-40 flex-1">
                <p className="text-sm font-medium">{p.setup}</p>
                <p className="text-muted text-xs">
                  {p.trades} trade{p.trades === 1 ? "" : "s"} · {VERDICT_WORDS[p.verdict]}
                </p>
                <div className="bg-foreground/[0.06] mt-1.5 h-1.5 w-40 overflow-hidden rounded-full">
                  <div
                    className="bg-brand h-full rounded-full"
                    style={{ width: `${p.progress * 100}%` }}
                  />
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <dt className="text-muted">Win rate</dt>
                  <dd className="tabular text-sm font-semibold">{Math.round(p.winRate * 100)}%</dd>
                </div>
                <div>
                  <dt className="text-muted">Expectancy</dt>
                  <dd
                    className={cn(
                      "tabular text-sm font-semibold",
                      p.expectancyR >= 0 ? "text-profit" : "text-loss",
                    )}
                  >
                    {formatR(p.expectancyR)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Drawdown</dt>
                  <dd className="tabular text-sm font-semibold">{p.maxDrawdownR.toFixed(1)}R</dd>
                </div>
              </dl>
              <Curve points={p.curve} />
            </div>
            <p className="mt-2 text-sm leading-relaxed">{proofLine(p)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
