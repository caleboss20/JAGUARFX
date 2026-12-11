"use client";
/**
 * Jaguar's slider: a thin track, the part up to the value filled in amber, and
 * a small round handle. One component for every slider in the app, so they all
 * look and behave the same.
 *
 * It's a native <input type="range"> underneath (keyboard, touch and screen
 * readers work as usual); only its look is ours, set by `.jaguar-range` in
 * globals.css. The filled part is a CSS variable, `--fill`, from 0% to 100%.
 */
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Read out by screen readers (the visible label sits beside it). */
  label: string;
  className?: string;
}) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={label}
      className={cn("jaguar-range min-w-0 flex-1", className)}
      style={{ "--fill": `${Math.min(100, Math.max(0, fill))}%` } as CSSProperties}
    />
  );
}
