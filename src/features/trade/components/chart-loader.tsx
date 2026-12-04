"use client";
/**
 * What the chart shows while its candles are on the way. Not a spinner: a tiny
 * chart drawing itself candle by candle, the live price if we already have it,
 * and a short trading tip, so the wait feels like part of the app. A slow
 * network gets an honest, calm message instead of an endless wheel.
 */
import { Hourglass, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";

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

const TIPS = [
  "Decide where you'll get out before you get in: set a stop loss.",
  "Risking 1% a trade means 10 losses in a row still leave you 90%.",
  "No trade is a trade. Waiting for a clean setup is a skill.",
  "Check the news calendar: big announcements move prices fast.",
  "Bigger timeframes show the trend, smaller ones show the entry.",
  "Write down why you took a trade. Your journal is your coach.",
  "A take profit at least twice your stop keeps the maths on your side.",
];

export function ChartLoader({ name, price }: { name: string; price?: string }) {
  const [seconds, setSeconds] = useState(0);
  // A different first tip per market (not random: the server and browser must agree).
  const tip = [...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % TIPS.length;
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const tipIndex = (tip + Math.floor(seconds / 6)) % TIPS.length;
  const slow = seconds >= 4;

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-4 px-4 text-center">
      {/* The little chart: candles form one after another, then start over. */}
      <div className="relative h-24 w-44" aria-hidden>
        <div className="border-foreground/10 absolute inset-x-0 top-1/2 border-t border-dashed" />
        {CANDLES.map((c, i) => (
          <div
            key={i}
            className="absolute flex h-full w-3.5 justify-center"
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

      <div className="space-y-1">
        <p className="text-foreground text-[13px] font-semibold">
          {name}
          {price && (
            <span className="tabular text-muted ml-2 font-medium">
              {price}
              <span className="bg-brand ml-1.5 inline-block size-1.5 animate-pulse rounded-full align-middle" />
            </span>
          )}
        </p>
        <p className="text-muted text-[12px]" role="status" aria-live="polite">
          {slow ? (
            <span className="flex flex-col items-center gap-1">
              <Hourglass className="text-brand-ink size-4" />
              {seconds >= 9
                ? "Still coming. Your connection is slow, the chart will appear by itself."
                : "Your connection looks slow. Hang on, the candles are on the way."}
            </span>
          ) : (
            "Drawing your chart"
          )}
        </p>
      </div>

      <p
        key={tipIndex}
        className="loader-tip border-border text-muted flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-[11.5px] leading-snug"
      >
        <Lightbulb className="text-brand-ink mt-px size-3.5 shrink-0" />
        {TIPS[tipIndex]}
      </p>
    </div>
  );
}
