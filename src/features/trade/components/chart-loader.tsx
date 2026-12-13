"use client";
/**
 * What the chart shows while its candles are on the way: a blank screen (white
 * in light mode, dark in dark mode) with one thing in the middle, a little
 * chart drawing itself candle by candle. Only a really slow network adds a
 * quiet line underneath.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Heights (open to close) and wicks of the little candles, as % of the box. */
const CANDLES = [
  { y: 50, h: 26, wick: 40 },
  { y: 40, h: 20, wick: 34 },
  { y: 44, h: 30, wick: 44 },
  { y: 30, h: 22, wick: 36 },
  { y: 22, h: 28, wick: 42 },
  { y: 28, h: 16, wick: 30 },
  { y: 12, h: 24, wick: 38 },
];

export function ChartLoader({
  name,
  quiet = false,
}: {
  name: string;
  /** A small chart in a layout: no slow-connection line (the selected chart says it once). */
  quiet?: boolean;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col items-center gap-5">
      <span className="sr-only">Loading the {name} chart</span>
      {/* The little chart: candles form one after another, then start over. */}
      <div className="relative h-16 w-28" aria-hidden>
        {CANDLES.map((c, i) => (
          <div
            key={i}
            className="absolute flex h-full w-2.5 justify-center"
            style={{ left: `${i * 14.5 + 1}%` }}
          >
            <span
              className="loader-candle bg-foreground/25 absolute w-px origin-bottom"
              style={{
                top: `${c.y - (c.wick - c.h) / 2}%`,
                height: `${c.wick}%`,
                animationDelay: `${i * 0.18}s`,
              }}
            />
            <span
              className="loader-candle bg-brand absolute w-full origin-bottom rounded-[2px]"
              style={{ top: `${c.y}%`, height: `${c.h}%`, animationDelay: `${i * 0.18}s` }}
            />
          </div>
        ))}
      </div>
      <p
        className={cn(
          "text-muted h-4 text-[11.5px] transition-opacity duration-500",
          seconds >= 6 && !quiet ? "opacity-100" : "opacity-0",
        )}
      >
        Slow connection. Your chart is on the way.
      </p>
    </div>
  );
}
