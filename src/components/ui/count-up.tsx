"use client";
/**
 * A number that counts up from 0 to `value` the first time it scrolls into view.
 *
 * - IntersectionObserver starts it when visible (no scroll listeners).
 * - requestAnimationFrame + an ease-out curve: fast at first, gently
 *   settling on the final number, like a stats counter on a trading site.
 * - The FINAL number is rendered on the server and kept for screen readers
 *   (aria-label), so the page never shows a wrong value without JavaScript.
 */
import { useEffect, useRef, useState } from "react";

/** Fast start, slow finish. */
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export function CountUp({
  value,
  prefix = "",
  suffix = "",
  duration = 2000,
  className,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  /** Animation length in milliseconds. */
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // Start at the final value so server HTML (and no-JS visitors) are correct.
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let frameId = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect(); // count once

        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          setDisplay(Math.round(value * easeOutExpo(progress)));
          if (progress < 1) frameId = requestAnimationFrame(tick);
        };
        frameId = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );

    // Reset to 0 only once we know JavaScript is running and will animate it.
    frameId = requestAnimationFrame(() => setDisplay(0));
    observer.observe(el);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, [value, duration]);

  return (
    <span
      ref={ref}
      className={className}
      aria-label={`${prefix}${value.toLocaleString("en-US")}${suffix}`}
    >
      <span aria-hidden className="tabular">
        {prefix}
        {display.toLocaleString("en-US")}
        {suffix}
      </span>
    </span>
  );
}
