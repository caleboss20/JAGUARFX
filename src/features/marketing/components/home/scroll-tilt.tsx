"use client";

/**
 * Hero screenshot: starts tipped back in 3D and a little smaller, then
 * stands up flat and full size as you scroll down to it, tied to the scroll
 * position (scroll back up and it tips back). Motion's useScroll, smoothed
 * with a spring so it glides instead of following every wheel tick.
 */
import { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "motion/react";

export function ScrollTilt({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.25"] });
  const p = useSpring(scrollYProgress, { stiffness: 80, damping: 24, mass: 0.9 });
  const rotateX = useTransform(p, [0, 1], [24, 0]);
  const scale = useTransform(p, [0, 1], [0.9, 1]);
  const opacity = useTransform(p, [0, 0.35], [0.55, 1]);
  return (
    <div ref={ref} style={{ perspective: 1400 }}>
      <motion.div style={{ rotateX, scale, opacity, transformOrigin: "50% 0%" }}>
        {children}
      </motion.div>
    </div>
  );
}
