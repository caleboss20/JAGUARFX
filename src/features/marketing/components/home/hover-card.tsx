"use client";

/**
 * Homepage card hover, built with Motion (motion.dev) springs:
 *
 * - <HoverCard>: the card tilts a few degrees toward the mouse and lifts a
 *   little. Springs, not timed transitions, so it follows the hand softly
 *   and settles back smoothly when you leave (no snap, no bounce).
 * - <HoverArt>: a layer inside the card (a 3D object, the person, a chart)
 *   that drifts with the mouse a bit more than the card, so it feels like it
 *   floats in front of it (parallax), and grows slightly while hovered.
 * - <HoverLight>: a soft light under the cursor that fades in on hover.
 *
 * Mouse only: touch screens get the plain card (no sticky hover on phones).
 */
import { createContext, useContext, useRef } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";

/** Soft, slightly heavy spring: follows the mouse calmly, no overshoot. */
const FOLLOW = { stiffness: 140, damping: 22, mass: 0.8 };
const FADE = { stiffness: 90, damping: 20, mass: 1 };

type Hover = {
  /** Mouse position across the card, -1 (left/top) to 1 (right/bottom). */
  px: MotionValue<number>;
  py: MotionValue<number>;
  /** 0 = not hovered, 1 = hovered (sprung). */
  on: MotionValue<number>;
  /** Mouse position on the page, for the light. */
  cx: MotionValue<number>;
  cy: MotionValue<number>;
};

const HoverContext = createContext<Hover | null>(null);

export function HoverCard({
  className,
  children,
  tilt = 5,
}: {
  className?: string;
  children: React.ReactNode;
  /** Most the card leans, in degrees. */
  tilt?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawOn = useMotionValue(0);
  const cx = useMotionValue(0);
  const cy = useMotionValue(0);
  const px = useSpring(rawX, FOLLOW);
  const py = useSpring(rawY, FOLLOW);
  const on = useSpring(rawOn, FADE);

  const rotateY = useTransform(px, (v) => v * tilt);
  const rotateX = useTransform(py, (v) => -v * tilt);
  const y = useTransform(on, (v) => v * -6);

  function move(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    rawX.set(((e.clientX - r.left) / r.width) * 2 - 1);
    rawY.set(((e.clientY - r.top) / r.height) * 2 - 1);
    cx.set(e.clientX);
    cy.set(e.clientY);
    rawOn.set(1);
  }
  function leave() {
    rawX.set(0);
    rawY.set(0);
    rawOn.set(0);
  }

  return (
    <HoverContext.Provider value={{ px, py, on, cx, cy }}>
      <motion.div
        ref={ref}
        onPointerMove={move}
        onPointerLeave={leave}
        style={{ rotateX, rotateY, y, transformPerspective: 1100 }}
        className={className}
      >
        {children}
      </motion.div>
    </HoverContext.Provider>
  );
}

/** Fallback values when used outside a HoverCard (nothing moves). */
function useHover(): Hover {
  const ctx = useContext(HoverContext);
  const zero = useMotionValue(0);
  return ctx ?? { px: zero, py: zero, on: zero, cx: zero, cy: zero };
}

export function HoverArt({
  className,
  children,
  depth = 12,
  grow = 0.05,
  rise = 10,
}: {
  className?: string;
  children: React.ReactNode;
  /** How far (px) it drifts with the mouse. Bigger = feels closer. */
  depth?: number;
  /** Extra size while hovered (0.05 = 5%). */
  grow?: number;
  /** How far (px) it rises while hovered. */
  rise?: number;
}) {
  const { px, py, on } = useHover();
  const x = useTransform(px, (v) => v * depth);
  const y = useTransform([py, on], ([p, h]) => (p as number) * depth * 0.6 - (h as number) * rise);
  const scale = useTransform(on, (v) => 1 + v * grow);
  return (
    <motion.div aria-hidden style={{ x, y, scale }} className={className}>
      {children}
    </motion.div>
  );
}

export function HoverLight() {
  const { on, cx, cy } = useHover();
  const ref = useRef<HTMLDivElement>(null);
  // Mouse position relative to this layer (it may not start where the card does).
  const lx = useTransform(cx, (v) => v - (ref.current?.getBoundingClientRect().left ?? 0));
  const ly = useTransform(cy, (v) => v - (ref.current?.getBoundingClientRect().top ?? 0));
  const background = useMotionTemplate`radial-gradient(380px circle at ${lx}px ${ly}px, var(--hover-spot), transparent 70%)`;
  return (
    <motion.div
      ref={ref}
      aria-hidden
      style={{ background, opacity: on }}
      className="pointer-events-none absolute inset-0 -z-10 rounded-3xl"
    />
  );
}
