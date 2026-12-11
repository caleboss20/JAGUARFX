"use client";
/**
 * Counts the time you really spend in Jaguar (see time-spent.ts): every
 * TICK_MS while the tab is visible and you've used the mouse or keyboard in
 * the last IDLE_MS. Time on the Trade and Backtesting pages also counts as
 * chart time. Mounted once for every platform page; renders nothing.
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { addTick, IDLE_MS, readTimeSpent, TICK_MS, TIME_SPENT_KEY } from "../time-spent";

/** Pages where you're looking at a chart. */
const CHART_PAGES = ["/trade", "/backtest"];

export function TimeTracker() {
  const path = usePathname();
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  useEffect(() => {
    let lastActive = Date.now();
    const active = () => {
      lastActive = Date.now();
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState !== "visible" || now - lastActive > IDLE_MS) return;
      try {
        const before = readTimeSpent(localStorage.getItem(TIME_SPENT_KEY));
        const onChart = CHART_PAGES.some((p) => pathRef.current?.startsWith(p));
        const next = addTick(before, now, onChart);
        if (next !== before) localStorage.setItem(TIME_SPENT_KEY, JSON.stringify(next));
      } catch {
        // Storage blocked or full: the time just isn't counted this visit.
      }
    };
    const id = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, active));
    };
  }, []);
  return null;
}
