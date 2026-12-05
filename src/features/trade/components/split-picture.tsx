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

  const line = (rr: number, label: string, cls: string, dashed = false, from = 0) => (
    <g>
      <line
        x1={x(from)}
        x2={W - 4}
        y1={y(rr)}
        y2={y(rr)}
        className={cls}
        strokeWidth={1}
        strokeDasharray={dashed ? "3 3" : undefined}
      />
      <text x={4} y={y(rr) + 3} className="fill-muted" fontSize={8.5}>
        {label}
      </text>
    </g>
  );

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
        {target !== undefined && line(rOf(target), `Target ${px(target)}`, "stroke-profit")}
        {parts.map((p, i) => (
          <Fragment key={i}>{line(rOf(p.price), `Part ${i + 1}`, "stroke-profit/60", true)}</Fragment>
        ))}
        {line(0, `Entry ${px(entry)}`, "stroke-foreground/40")}
        {/* The stop: where it starts, and (after part 1) at entry */}
        <line
          x1={x(0)}
          x2={be ? x(partT[0]) : W - 4}
          y1={y(-1)}
          y2={y(-1)}
          className="stroke-loss"
          strokeWidth={1.2}
        />
        <text x={4} y={y(-1) + 3} className="fill-muted" fontSize={8.5}>
          Stop {px(stop)}
        </text>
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
            <text
              x={x(partT[i]) - 2}
              y={y(rOf(p.price)) - 6}
              className="fill-profit"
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
          className={ending === "target" ? "fill-profit" : "fill-muted"}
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
