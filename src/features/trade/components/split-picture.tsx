"use client";
/**
 * Take profit in parts, as a picture: a small chart drawn with the order's
 * own levels. The price line draws itself: up to the first part (half
 * closes), the stop jumps to entry, then either on to the target or back
 * down to entry. Two buttons switch between those two endings.
 */
import { Fragment, useState } from "react";
import { cn } from "@/lib/utils";

const W = 300;
const H = 150;
/** Smallest gap between two labels on the left, in picture units. */
const LABEL_GAP = 10;

/**
 * Spreads labels so none overlap: sorted top to bottom, each one is pushed
 * down at least LABEL_GAP below the one above, then the whole stack is moved
 * back up if it runs off the bottom. Returns the y for each label, in order.
 */
export function spreadLabels(ys: number[], min: number, max: number, gap = LABEL_GAP): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const out = order.map((o) => Math.max(o.y, min));
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k], out[k - 1] + gap);
  const over = out.length ? out[out.length - 1] - max : 0;
  if (over > 0)
    for (let k = out.length - 1; k >= 0; k--) {
      out[k] = Math.min(out[k] - over, k < out.length - 1 ? out[k + 1] - gap : Infinity);
    }
  const res = new Array<number>(ys.length);
  order.forEach((o, k) => (res[o.i] = out[k]));
  return res;
}

const px = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 5 });

export function SplitPicture({
  side,
  entry,
  stop,
  parts,
  target,
  be,
}: {
  side: "buy" | "sell";
  entry: number;
  stop: number;
  parts: { price: number }[];
  target: number | undefined;
  be: boolean;
}) {
  const [ending, setEnding] = useState<"target" | "turn">("target");
  const d = side === "buy" ? 1 : -1;
  const r = Math.abs(entry - stop);
  const top = target ?? parts[parts.length - 1].price + d * r;
  // Price on the picture's vertical scale, in R from entry (stop = -1).
  const rOf = (p: number) => ((p - entry) * d) / r;
  const maxR = Math.max(rOf(top), 1) + 0.3;
  const y = (rr: number) => 12 + (1 - (rr + 1.3) / (maxR + 1.3)) * (H - 24);
  const x = (t: number) => 96 + t * (W - 104);

  // The price path, in R: wiggles up to each part, then the ending.
  const pathR: [number, number][] = [
    [0, 0],
    [0.08, -0.35],
    [0.16, 0.2],
  ];
  const partT = parts.map((_, i) => 0.3 + i * 0.18);
  parts.forEach((p, i) => {
    const pr = rOf(p.price);
    pathR.push([partT[i] - 0.06, pr - 0.4], [partT[i], pr]);
  });
  const lastT = partT[partT.length - 1];
  if (ending === "target")
    pathR.push([lastT + 0.1, rOf(parts[parts.length - 1].price) - 0.3], [0.9, rOf(top)]);
  else pathR.push([lastT + 0.12, 0.4], [0.9, be ? 0 : -1]);
  const path = pathR
    .map(([t, rr], i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(rr).toFixed(1)}`)
    .join(" ");
  const endR = pathR[pathR.length - 1][1];

  const line = (rr: number, cls: string, dashed = false) => (
    <line
      x1={x(0)}
      x2={W - 4}
      y1={y(rr)}
      y2={y(rr)}
      className={cls}
      strokeWidth={1}
      strokeDasharray={dashed ? "3 3" : undefined}
    />
  );

  // Labels on the left, spread apart when lines are close (e.g. part 2 near the target).
  const labels = [
    ...(target !== undefined ? [{ rr: rOf(target), text: `Target ${px(target)}` }] : []),
    ...parts.map((p, i) => ({ rr: rOf(p.price), text: `Part ${i + 1}` })),
    { rr: 0, text: `Entry ${px(entry)}` },
    { rr: -1, text: `Stop ${px(stop)}` },
  ];
  const labelY = spreadLabels(
    labels.map((l) => y(l.rr) + 3),
    9,
    H - 3,
  );
  // "part N closes" sits above its dot, or below when the next line up is too close.
  const levelsAbove = (rr: number) =>
    [...parts.map((p) => rOf(p.price)), ...(target !== undefined ? [rOf(target)] : [])].filter(
      (o) => o > rr,
    );
  const partLabelBelow = parts.map((p) => {
    const py = y(rOf(p.price));
    return levelsAbove(rOf(p.price)).some((o) => py - y(o) < 14);
  });

  return (
    <div className="mt-2">
      <div className="bg-foreground/[0.05] mb-1.5 grid grid-cols-2 gap-0.5 rounded p-0.5">
        {(["target", "turn"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setEnding(k)}
            aria-pressed={ending === k}
            className={cn(
              "rounded px-1 py-0.5 text-[10.5px] font-medium",
              ending === k ? "bg-surface text-foreground" : "text-muted",
            )}
          >
            {k === "target" ? "Reaches the target" : "Turns after part 1"}
          </button>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="bg-surface w-full rounded"
        role="img"
        aria-label="A picture of this order closing in parts"
      >
        {target !== undefined && line(rOf(target), "stroke-profit")}
        {parts.map((p, i) => (
          <Fragment key={i}>{line(rOf(p.price), "stroke-profit/60", true)}</Fragment>
        ))}
        {line(0, "stroke-foreground/40")}
        {labels.map((l, i) => (
          <text key={l.text} x={4} y={labelY[i]} className="fill-muted" fontSize={8.5}>
            {l.text}
          </text>
        ))}
        {/* The stop: where it starts, and (after part 1) at entry */}
        <line
          x1={x(0)}
          x2={be ? x(partT[0]) : W - 4}
          y1={y(-1)}
          y2={y(-1)}
          className="stroke-loss"
          strokeWidth={1.2}
        />
        {be && (
          <>
            <line
              x1={x(partT[0])}
              x2={x(partT[0])}
              y1={y(-1)}
              y2={y(0)}
              className="stroke-loss"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
            <line
              x1={x(partT[0])}
              x2={W - 4}
              y1={y(0) + 1.5}
              y2={y(0) + 1.5}
              className="stroke-loss"
              strokeWidth={1.2}
            />
            <text x={x(partT[0]) + 3} y={y(-0.5)} className="fill-loss" fontSize={8}>
              stop moves up
            </text>
          </>
        )}
        {/* Price, drawing itself */}
        <path
          key={ending}
          d={path}
          fill="none"
          className="stroke-brand split-draw"
          strokeWidth={2}
          strokeLinejoin="round"
          pathLength={1}
        />
        {parts.map((p, i) => (
          <g key={i}>
            <circle cx={x(partT[i])} cy={y(rOf(p.price))} r={3.5} className="fill-profit" />
            {/* Crowded (a line just above): beside the dot instead of over it */}
            <text
              x={x(partT[i]) - (partLabelBelow[i] ? 7 : 2)}
              y={y(rOf(p.price)) + (partLabelBelow[i] ? 3 : -6)}
              className="fill-profit stroke-surface"
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={8.5}
              fontWeight={600}
              textAnchor="end"
            >
              part {i + 1} closes
            </text>
          </g>
        ))}
        <circle
          cx={x(0.9)}
          cy={y(endR)}
          r={3.5}
          className={ending === "target" ? "fill-profit" : "fill-foreground/50"}
        />
        <text
          x={x(0.9)}
          y={y(endR) + (ending === "target" ? -6 : 12)}
          className={cn(ending === "target" ? "fill-profit" : "fill-muted", "stroke-surface")}
          strokeWidth={3}
          paintOrder="stroke"
          fontSize={8.5}
          fontWeight={600}
          textAnchor="end"
        >
          {ending === "target"
            ? "rest closes at target"
            : be
              ? "rest closes at entry"
              : "rest hits the stop"}
        </text>
      </svg>
    </div>
  );
}
