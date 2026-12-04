/**
 * A small candlestick picture (SVG) for Hunt's "Then" and "Now" views.
 * Marks the setup's candle with an amber band and the swept level with a
 * dashed amber line; candles after the moment ("what happened next") are
 * faded until you choose to see them.
 */
import { cn } from "@/lib/utils";
import type { Bar } from "../hunt";

export function MiniCandles({
  bars,
  at,
  level,
  showAfter = true,
  className,
}: {
  bars: Bar[];
  /** The setup's candle (amber band). */
  at?: number;
  level?: number;
  /** Draw the candles after `at` (else they're hidden behind a veil). */
  showAfter?: boolean;
  className?: string;
}) {
  const W = 300;
  const H = 120;
  const pad = 6;
  if (!bars.length) return null;
  const hi = Math.max(...bars.map((b) => b.h), level ?? -Infinity);
  const lo = Math.min(...bars.map((b) => b.l), level ?? Infinity);
  const span = hi - lo || 1;
  const y = (p: number) => pad + ((hi - p) / span) * (H - pad * 2);
  const step = W / bars.length;
  const body = Math.max(1.5, step * 0.62);
  const hideFrom = !showAfter && at !== undefined ? at + 1 : bars.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn("block h-full w-full", className)}
      aria-hidden
    >
      {at !== undefined && (
        <rect
          x={at * step}
          y={0}
          width={step}
          height={H}
          className="fill-[var(--color-brand)]"
          opacity={0.14}
        />
      )}
      {level !== undefined && (
        <line
          x1={0}
          x2={W}
          y1={y(level)}
          y2={y(level)}
          className="stroke-[var(--color-brand)]"
          strokeWidth={1}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {bars.slice(0, hideFrom).map((b, i) => {
        const up = b.c >= b.o;
        const cx = i * step + step / 2;
        const color = up ? "var(--color-profit)" : "var(--color-loss)";
        return (
          <g key={b.t}>
            <line
              x1={cx}
              x2={cx}
              y1={y(b.h)}
              y2={y(b.l)}
              stroke={color}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <rect
              x={cx - body / 2}
              y={y(Math.max(b.o, b.c))}
              width={body}
              height={Math.max(1, Math.abs(y(b.o) - y(b.c)))}
              fill={color}
            />
          </g>
        );
      })}
      {hideFrom < bars.length && (
        <rect
          x={hideFrom * step}
          y={0}
          width={W - hideFrom * step}
          height={H}
          className="fill-[var(--color-foreground)]"
          opacity={0.04}
        />
      )}
    </svg>
  );
}
