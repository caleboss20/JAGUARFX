"use client";
/**
 * Small floating glass card with a live price and a sparkline that draws
 * itself tick by tick. Used in the hero to make the page feel alive.
 *
 * Reads from the shared live store (no WebSocket of its own). Renders
 * nothing until the first price arrives, then fades in.
 */
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLiveTick } from "../live-store";

const WIDTH = 120;
const HEIGHT = 36;

export function LivePriceCard({
  symbol,
  label,
  className,
}: {
  symbol: string;
  label: string;
  className?: string;
}) {
  const tick = useLiveTick(symbol);
  if (!tick) return null;

  const isUp = tick.changePercent24h >= 0;

  return (
    <div
      className={cn("glass animate-fade-up w-56 rounded-xl p-4 text-left", className)}
      aria-label={`${label} live price`}
    >
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="text-foreground/50 flex items-center gap-1.5">
          <span className="bg-profit size-1.5 animate-pulse rounded-full" />
          Live
        </span>
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span
          key={tick.price} // restart the flash animation on every new price
          className={cn(
            "tabular -mx-1 rounded-sm px-1 text-lg font-semibold",
            tick.direction === "up" && "animate-flash-up",
            tick.direction === "down" && "animate-flash-down",
          )}
        >
          {formatPrice(tick.price)}
        </span>
        <span className={cn("tabular text-xs font-medium", isUp ? "text-profit" : "text-loss")}>
          {formatPercent(tick.changePercent24h)}
        </span>
      </div>

      <Sparkline points={tick.history} isUp={isUp} />
    </div>
  );
}

/** Tiny line chart of recent prices, scaled to fill the box. */
function Sparkline({ points, isUp }: { points: number[]; isUp: boolean }) {
  // Need at least 2 points to draw a line. Until then, show a flat baseline.
  const data = points.length > 1 ? points : [points[0], points[0]];
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const coords = data
    .map((p, i) => {
      const x = (i / (data.length - 1)) * WIDTH;
      const y = HEIGHT - ((p - min) / range) * (HEIGHT - 4) - 2; // 2px padding top/bottom
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-3 h-9 w-full" aria-hidden>
      <polyline
        points={coords}
        fill="none"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        className={isUp ? "stroke-profit" : "stroke-loss"}
      />
    </svg>
  );
}
