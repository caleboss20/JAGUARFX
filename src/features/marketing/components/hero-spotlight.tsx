"use client";
/**
 * Interactive layer for the hero photo: a "flashlight" that follows the cursor
 * (you hunt around the dark jungle and find the jaguar) plus a subtle
 * parallax shift that gives the photo depth.
 *
 * Performance: the mouse position is written straight into CSS variables
 * (--mx/--my and --px/--py) on this element. React never re-renders on mouse
 * move; the browser just repaints the gradient and transform.
 *
 * Only active on devices with a real mouse (hover: hover + pointer: fine);
 * on touch screens the light simply rests on the jaguar's eyes.
 * With "reduce motion" on, the flashlight still follows the mouse (it only
 * moves when the user moves), but the parallax shift is skipped.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function HeroSpotlight({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!hasMouse) return;

    // Listen on the whole section (the parent), because text sits on top of this layer.
    const section = el.parentElement;
    if (!section) return;

    let frameId = 0;
    const onMove = (e: PointerEvent) => {
      // Batch updates to once per animation frame (mouse events can fire faster).
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const rect = section.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width; // 0 (left) .. 1 (right)
        const y = (e.clientY - rect.top) / rect.height; // 0 (top) .. 1 (bottom)
        el.style.setProperty("--px", `${x * 100}%`);
        el.style.setProperty("--py", `${y * 100}%`);
        if (!reduceMotion) {
          el.style.setProperty("--mx", `${(x - 0.5) * 2}`); // -1 .. 1
          el.style.setProperty("--my", `${(y - 0.5) * 2}`);
        }
      });
    };

    section.addEventListener("pointermove", onMove);
    return () => {
      section.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      // Defaults: light rests on the jaguar's eyes, no parallax offset.
      style={{ "--px": "42%", "--py": "32%", "--mx": "0", "--my": "0" } as React.CSSProperties}
      className={cn("absolute inset-0 -z-10 overflow-hidden", className)}
    >
      {/* Parallax: the photo drifts opposite to the cursor, max ~14px */}
      <div className="absolute -inset-6 [transform:translate3d(calc(var(--mx)*-14px),calc(var(--my)*-14px),0)] transition-transform duration-700 ease-out">
        {children}
      </div>

      {/* Flashlight: darkness everywhere except a soft circle around the cursor */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(520px_circle_at_var(--px)_var(--py),transparent_0%,rgb(10_10_11/0.55)_70%)] transition-[background] duration-200" />
    </div>
  );
}
