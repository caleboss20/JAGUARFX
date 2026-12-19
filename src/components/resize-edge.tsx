"use client";
/**
 * The handle on the top edge of a panel at the bottom of the screen: drag it, or
 * use the arrow keys, to make the panel taller or shorter. It sits in the panel
 * itself, which must be `relative`; the panel's owner keeps the height.
 */
import { useRef } from "react";

const SHORTEST = 140;
const KEY_STEP = 40;

export function ResizeEdge({
  label,
  onResize,
  getMaxHeight,
  onStart,
}: {
  label: string;
  /** The new height in px, all the way through a drag. */
  onResize: (height: number) => void;
  /** Tallest the panel may get (measured when a drag starts). */
  getMaxHeight: () => number;
  /** Before the first change: a folded panel opens here. */
  onStart?: () => void;
}) {
  const edge = useRef<HTMLDivElement>(null);
  const height = () => edge.current?.parentElement?.getBoundingClientRect().height ?? 0;
  const resizer = () => {
    const tallest = getMaxHeight();
    return (to: number) => onResize(Math.min(tallest, Math.max(SHORTEST, to)));
  };

  function startDrag(e: React.PointerEvent) {
    const startY = e.clientY;
    const from = height();
    const resize = resizer();
    onStart?.();
    const onMove = (ev: PointerEvent) => resize(from + (startY - ev.clientY));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <div
      ref={edge}
      role="separator"
      tabIndex={0}
      aria-orientation="horizontal"
      aria-label={label}
      onPointerDown={startDrag}
      onKeyDown={(e) => {
        const by = e.key === "ArrowUp" ? KEY_STEP : e.key === "ArrowDown" ? -KEY_STEP : 0;
        if (!by) return;
        e.preventDefault();
        onStart?.();
        resizer()(height() + by);
      }}
      className="group absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize touch-none justify-center outline-none"
    >
      <span className="bg-border group-hover:bg-brand group-focus-visible:bg-brand mt-1 h-1 w-10 rounded-full transition-colors" />
    </div>
  );
}
