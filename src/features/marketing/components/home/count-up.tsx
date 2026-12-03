"use client";

/**
 * A number that counts to its value when it scrolls into view (EquityEdge
 * style), slowing down gently at the end instead of stopping at once.
 *
 * - Counts once, the first time at least 40% of it is on screen.
 * - Server HTML (and no-JavaScript visitors) show the final value.
 * - Still counts when Windows / macOS animations are turned off: nothing
 *   moves across the screen, only digits change, so it is safe for people
 *   who get dizzy from motion.
 * - tabular-nums keeps the width steady while the digits change.
 */
import { useEffect, useRef, useState } from "react";

const fmt = new Intl.NumberFormat("en-US");

/** Fast at first, then a long soft slow-down (ease-out quint). */
const easeOut = (t: number) => 1 - Math.pow(1 - t, 5);

export function CountUp({
  from = 0,
  to,
  prefix = "",
  suffix = "",
  duration = 2600,
}: {
  from?: number;
  to: number;
  prefix?: string;
  suffix?: string;
  /** Milliseconds from start to finish. */
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setValue(from);
    let frame = 0;
    const run = () => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        setValue(Math.round(from + (to - from) * easeOut(t)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          io.disconnect();
          run();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [from, to, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {fmt.format(value)}
      {suffix}
    </span>
  );
}
