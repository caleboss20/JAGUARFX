/**
 * A candlestick that replaces the full stop at the end of a headline line:
 *
 *   "Wait like a jaguar▮"  red, bearish:  the market falls while you wait
 *   "Trade like one▮"      green, bullish: then you strike
 *
 * Built from plain <span>s sized in `em`, so it scales with the headline's
 * font size on every screen. Pure CSS animation, no JavaScript:
 *   1. the wick appears, then the body GROWS from its open price
 *      (up for bullish, down for bearish), like a candle forming
 *   2. the body keeps gently "ticking", like a live, still-open candle
 *
 * Decorative only (aria-hidden): the real full stop is kept for screen readers
 * by the parent (see hero.tsx).
 */
import { cn } from "@/lib/utils";

export function HeadlineCandle({ trend, delay = 0 }: { trend: "up" | "down"; delay?: number }) {
  const isUp = trend === "up";
  const color = isUp ? "bg-profit" : "bg-loss";

  return (
    <span
      aria-hidden
      className="relative ml-[0.08em] inline-block h-[0.72em] w-[0.2em] align-baseline"
      style={{
        filter: `drop-shadow(0 0 0.12em ${isUp ? "rgb(34 197 94 / 0.55)" : "rgb(239 68 68 / 0.55)"})`,
      }}
    >
      {/* Wick: high to low, fades in first */}
      <span
        className={cn(
          "animate-fade-up absolute inset-y-0 left-1/2 w-[0.035em] -translate-x-1/2 rounded-full",
          color,
        )}
        style={{ animationDelay: `${delay}ms` }}
      />

      {/* Body: grows from the open price. Bullish opens at the bottom and grows UP
          (origin-bottom); bearish opens at the top and grows DOWN (origin-top). */}
      <span
        className={cn(
          "animate-candle-grow absolute inset-x-0 top-[20%] bottom-[16%]",
          isUp ? "origin-bottom" : "origin-top",
        )}
        style={{ animationDelay: `${delay + 150}ms` }}
      >
        {/* Inner layer "ticks" forever after forming (separate element, so the two animations don't clash) */}
        <span
          className={cn(
            "animate-candle-tick absolute inset-0 rounded-[0.03em]",
            color,
            isUp ? "origin-bottom" : "origin-top",
          )}
          style={{ animationDelay: `${delay + 1100}ms` }}
        />
      </span>
    </span>
  );
}
