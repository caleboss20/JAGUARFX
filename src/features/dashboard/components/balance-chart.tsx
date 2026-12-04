"use client";

/**
 * Balance over the chosen period: one point per closed trade. Hover (or
 * touch) to read the balance and date at any point. Plain SVG: light, sharp
 * at any size, and it follows the theme through CSS colours.
 */
import { useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import type { CurvePoint } from "../dashboard-stats";

const W = 800;
const H = 260;
const PAD = 8;

export function BalanceChart({ points }: { points: CurvePoint[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | undefined>(undefined);

  const t0 = points[0]?.time ?? 0;
  const t1 = points.at(-1)?.time ?? 1;
  const values = points.map((p) => p.balance);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 1) {
    lo -= 50;
    hi += 50;
  }
  const pad = (hi - lo) * 0.12;
  lo -= pad;
  hi += pad;
  const x = (t: number) => PAD + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - PAD * 2);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.time)} ${y(p.balance)}`).join(" ");
  const area = `${line} L${x(t1)} ${H} L${x(t0)} ${H} Z`;

  function move(e: React.PointerEvent) {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const tx = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i].time - tx) < Math.abs(points[best].time - tx)) best = i;
    setHover(best);
  }

  const p = hover !== undefined ? points[hover] : undefined;
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad];

  return (
    <div className="relative flex min-h-56 flex-1 flex-col">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="min-h-56 w-full flex-1 touch-none"
        onPointerMove={move}
        onPointerLeave={() => setHover(undefined)}
        role="img"
        aria-label={`Balance from ${formatMoney(values[0] ?? 0)} to ${formatMoney(values.at(-1) ?? 0)}`}
      >
        <defs>
          <linearGradient id="bal-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-brand)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--color-brand)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <line
            key={v}
            x1="0"
            x2={W}
            y1={y(v)}
            y2={y(v)}
            className="stroke-foreground/[0.06]"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={area} fill="url(#bal-fill)" />
        <path
          d={line}
          fill="none"
          stroke="var(--color-brand)"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {p && (
          <line
            x1={x(p.time)}
            x2={x(p.time)}
            y1="0"
            y2={H}
            className="stroke-foreground/25"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {/* axis labels (HTML so they don't stretch with the SVG) */}
      <div className="text-muted pointer-events-none absolute inset-y-0 right-0 flex flex-col justify-between py-1 text-right text-[11px] tabular-nums">
        {ticks.map((v) => (
          <span key={v} className="money">
            {formatMoney(v)}
          </span>
        ))}
      </div>
      {p && (
        <div
          className="bg-surface-raised border-border pointer-events-none absolute top-2 rounded-lg border px-2.5 py-1.5 text-xs shadow-sm"
          style={{
            left: `clamp(0px, calc(${(x(p.time) / W) * 100}% - 60px), calc(100% - 130px))`,
          }}
        >
          <p className="money font-semibold tabular-nums">{formatMoney(p.balance)}</p>
          <p className="text-muted">
            {new Date(p.time).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
      )}
    </div>
  );
}
