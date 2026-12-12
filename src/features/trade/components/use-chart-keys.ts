"use client";
/**
 * The active chart's keyboard: one listener that turns key presses into
 * commands (chartCommandForKey in chart-shortcuts.ts) and hands them to the
 * chart (trade-chart.tsx `runChartCommand`). Only the active chart listens
 * (`enabled` is false for the small panes of a multi-chart layout), and
 * nothing fires while you type in a box or while a dialog is open.
 */
import { useEffect, useRef } from "react";
import { chartCommandForKey, isTypingTarget, type ChartCommand } from "../chart-shortcuts";

export function useChartKeys(
  enabled: boolean,
  drawingSelected: boolean,
  run: (command: ChartCommand) => void,
) {
  // The latest values, read when a key arrives, so the listener is added once.
  const latest = useRef({ drawingSelected, run });
  useEffect(() => {
    latest.current = { drawingSelected, run };
  });

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.repeat && !isRepeatable(e)) return;
      if (isTypingTarget(e.target)) return;
      if (document.querySelector("dialog[open]")) return; // a dialog has the keys
      const command = chartCommandForKey(e, { drawingSelected: latest.current.drawingSelected });
      if (!command) return;
      e.preventDefault();
      latest.current.run(command);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

/** Holding an arrow keeps moving or zooming the chart; other keys act once per press. */
const isRepeatable = (e: KeyboardEvent) => e.key.startsWith("Arrow");
