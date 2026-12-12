"use client";
/**
 * Mirror's two lines (discipline-curve.ts): what you actually made against
 * what you'd have made by following your own rules, with the honest verdict
 * and the rules you broke most. Drawn as plain SVG: two lines and a zero line.
 * The lines aren't profit or loss, so they use the text colour and amber,
 * never green and red; the amounts under them do use green and red.
 */
import { useMemo } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  curveVerdict,
  disciplineCurve,
  RULE_BREAK_WORDS,
  type CurvePoint,
} from "../discipline-curve";
import type { MirrorReview, MirrorTrade } from "../mirror";

/** Drawing area in SVG units (it scales to the card's width). */
const W = 600;
const H = 160;
const PAD = 6;

/** The two paths and where zero sits, scaled to the drawing area. */
function paths(points: CurvePoint[]) {
  const all = [0, ...points.flatMap((p) => [p.real, p.disciplined])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  // Start both lines at zero, before the first trade.
  const steps = points.length;
  const x = (i: number) => PAD + (i / steps) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
  const line = (pick: (p: CurvePoint) => number) =>
    [`M${x(0)},${y(0)}`, ...points.map((p, i) => `L${x(i + 1)},${y(pick(p))}`)].join(" ");
  return { real: line((p) => p.real), disciplined: line((p) => p.disciplined), zero: y(0) };
}

const signed = (n: number) => `${n >= 0 ? "+" : "-"}${formatMoney(Math.abs(n))}`;

export function DisciplineChart({
  trades,
  reviews,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
}) {
  const curve = useMemo(() => disciplineCurve(trades, reviews), [trades, reviews]);
  const drawn = useMemo(() => paths(curve.points), [curve.points]);
  if (curve.points.length < 2) return null;

  return (
    <section className="border-border bg-surface mt-6 rounded-xl border p-5">
      <h2 className="text-[17px] font-semibold tracking-tight">You, against your own rules</h2>
      <p className="text-muted mt-0.5 max-w-3xl text-[12.5px] leading-relaxed">
        Two running totals over all your trades. One is what you made. The other is what you&apos;d
        have made by keeping your own rules: no revenge trades, no stop moved further away, no
        oversized risk, and no trade your journal says broke your plan.
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_15rem]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-44 w-full"
          role="img"
          aria-label={`What you made: ${signed(curve.real)}. Following your rules: ${signed(curve.disciplined)}.`}
        >
          <line
            x1={0}
            x2={W}
            y1={drawn.zero}
            y2={drawn.zero}
            className="stroke-border"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={drawn.disciplined}
            fill="none"
            className="stroke-brand"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={drawn.real}
            fill="none"
            className="stroke-foreground"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div className="space-y-3 text-[13px]">
          <Total label="What you made" value={curve.real} swatch="bg-foreground" />
          <Total label="Following your rules" value={curve.disciplined} swatch="bg-brand" />
        </div>
      </div>

      <p className="mt-3 text-[14px] leading-relaxed font-medium">{curveVerdict(curve)}</p>

      {curve.byRule.length > 0 && (
        <ul className="border-border/70 mt-3 space-y-1 border-t pt-3 text-[12.5px]">
          {curve.byRule.map((r) => (
            <li key={r.rule} className="flex items-baseline justify-between gap-3">
              <span>
                {RULE_BREAK_WORDS[r.rule]}{" "}
                <span className="text-muted">
                  ({r.trades} trade{r.trades === 1 ? "" : "s"})
                </span>
              </span>
              <span
                className={cn("tabular font-medium", r.cost <= 0 ? "text-profit" : "text-loss")}
              >
                {r.cost > 0 ? "cost " : "paid "}
                {formatMoney(Math.abs(r.cost))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Total({ label, value, swatch }: { label: string; value: number; swatch: string }) {
  return (
    <div>
      <p className="text-muted flex items-center gap-2 text-[12px]">
        <span className={cn("h-0.5 w-4 rounded-full", swatch)} aria-hidden />
        {label}
      </p>
      <p
        className={cn(
          "tabular mt-0.5 text-[20px] font-semibold",
          value >= 0 ? "text-profit" : "text-loss",
        )}
      >
        {signed(value)}
      </p>
    </div>
  );
}
