"use client";

/**
 * "What could happen next": a Monte Carlo projection of the backtest.
 *
 * Your finished trades are shuffled into 500 possible futures of 100, 200 or
 * 300 trades. The fan shows the range: most futures land in the dark band,
 * nearly all in the light one. Below it, the same in plain words: the chance
 * of ending in profit, the drop and losing streak to expect.
 */
import { useMemo, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { monteCarlo } from "../backtest-engine";
import type { Session } from "../backtest-store";

const LENGTHS = [100, 200, 300];

/** About 30 evenly spaced points (always keeping the last), so the fan reads as a smooth shape. */
function thin<T>(list: T[]): T[] {
  const step = Math.max(1, Math.floor(list.length / 30));
  const out = list.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== list[list.length - 1]) out.push(list[list.length - 1]);
  return out;
}
const MIN_TRADES = 10;

export function MonteCarloCard({ session: s, balance }: { session: Session; balance: number }) {
  const [length, setLength] = useState(100);
  const rs = useMemo(() => s.trades.map((t) => t.r), [s.trades]);
  const mc = useMemo(
    () =>
      rs.length >= MIN_TRADES
        ? monteCarlo(rs, { start: balance, riskPct: s.riskPct, riskUsd: s.riskUsd, trades: length })
        : undefined,
    [rs, balance, s.riskPct, s.riskUsd, length],
  );

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h2 className="font-semibold">What could happen next</h2>
          <InfoTip title="Monte Carlo projection">
            Jaguar takes your finished trades and shuffles them into 500 possible futures, as if you
            kept trading the same way with the same risk. It doesn&apos;t predict the market: it
            shows the range of results your strategy tends to produce, including the unlucky runs.
            More trades in the backtest make it more reliable.
          </InfoTip>
        </div>
        <div
          className="bg-surface-raised flex rounded-lg p-0.5"
          role="group"
          aria-label="Number of future trades"
        >
          {LENGTHS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setLength(n)}
              aria-pressed={length === n}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium",
                length === n ? "bg-surface text-foreground" : "text-muted",
              )}
            >
              {n} trades
            </button>
          ))}
        </div>
      </div>

      {!mc ? (
        <p className="text-muted mt-3 text-sm">
          Finish {MIN_TRADES} trades in this backtest to see where {length} more could take you. You
          have {rs.length} so far.
        </p>
      ) : (
        <>
          <Fan bands={thin(mc.bands)} start={balance} />
          <div className="text-muted mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="bg-brand/35 size-2.5 rounded-sm" /> Most futures (half of them)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="bg-brand/12 size-2.5 rounded-sm" /> Nearly all (9 in 10)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="bg-brand h-0.5 w-3" /> The middle one
            </span>
          </div>
          <dl className="border-border bg-border mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4">
            <Fact
              label="Ends in profit"
              value={`${Math.round(mc.profitChance)}%`}
              hint={`of the futures finish ${length} trades above ${formatMoney(balance)}.`}
            />
            <Fact
              label="Typical result"
              value={formatMoney(mc.bands[length][2])}
              hint={`Unlucky: ${formatMoney(mc.bands[length][0])}. Lucky: ${formatMoney(mc.bands[length][4])}.`}
            />
            <Fact
              label="Drop to expect"
              value={`${mc.medianDrawdownPct.toFixed(1)}%`}
              hint="A fall from a high point that a typical future goes through. Plan to sit through it."
            />
            <Fact
              label="Losses in a row"
              value={String(mc.medianLosingRun)}
              hint={
                mc.halfLossChance >= 1
                  ? `And ${Math.round(mc.halfLossChance)}% of futures lose half the balance at some point: consider lower risk.`
                  : "A typical future has a streak this long. It's normal, not a broken strategy."
              }
            />
          </dl>
        </>
      )}
    </section>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-surface p-3">
      <dt className="text-muted text-xs">{label}</dt>
      <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
      <dd className="text-muted mt-0.5 text-xs leading-snug">{hint}</dd>
    </div>
  );
}

/** The fan of futures: 5-95% band, 25-75% band, the median, and the starting balance. */
function Fan({
  bands,
  start,
}: {
  bands: [number, number, number, number, number][];
  start: number;
}) {
  const W = 600;
  const H = 150;
  const lo = Math.min(start, ...bands.map((b) => b[0]));
  const hi = Math.max(start, ...bands.map((b) => b[4]));
  const x = (i: number) => (i / (bands.length - 1)) * W;
  const y = (v: number) => H - 4 - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 8);
  const area = (a: number, b: number) =>
    bands.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v[a]).toFixed(1)}`).join("") +
    bands
      .map((_, j) => {
        const i = bands.length - 1 - j;
        return `L${x(i).toFixed(1)},${y(bands[i][b]).toFixed(1)}`;
      })
      .join("") +
    "Z";
  const mid = bands
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v[2]).toFixed(1)}`)
    .join("");
  return (
    <div className="relative mt-4">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-40 w-full"
        role="img"
        aria-label="Range of possible balances over the coming trades"
      >
        <path d={area(0, 4)} className="fill-brand/12" />
        <path d={area(1, 3)} className="fill-brand/35" />
        <line
          x1={0}
          x2={W}
          y1={y(start)}
          y2={y(start)}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
          className="stroke-muted"
        />
        <path
          d={mid}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          className="stroke-brand"
        />
      </svg>
      <span className="text-muted absolute top-0 left-0 text-[11px] tabular-nums">
        {formatMoney(hi)}
      </span>
      <span className="text-muted absolute bottom-0 left-0 text-[11px] tabular-nums">
        {formatMoney(lo)}
      </span>
      <span
        className="text-muted absolute right-0 text-[11px]"
        style={{ top: `calc(${(y(start) / H) * 100}% - 16px)` }}
      >
        Today: {formatMoney(start)}
      </span>
    </div>
  );
}
