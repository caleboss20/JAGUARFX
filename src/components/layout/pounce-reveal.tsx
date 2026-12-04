"use client";
/**
 * Each homepage section moves in like a jaguar: it waits low and still
 * (crouched, a little to the side, half in shadow), then pounces into place
 * with a quick spring that overshoots a touch and settles.
 *
 * The sections themselves are never touched (no added classes): some of them
 * finish loading after this runs, and React expects them exactly as the
 * server sent them. Instead, this writes CSS rules into one <style> tag of
 * its own: "sections 2+ wait crouched", then "section N is in" as each one
 * scrolls into view. Nothing is hidden with "reduce motion" on, or before
 * this script runs.
 */
import { useEffect } from "react";

const SECTION = ".site-public main > section";

const CROUCHED = `${SECTION}:nth-of-type(n+2) {
  opacity: 0;
  transform: translate3d(-36px, 70px, 0) scale(0.95, 0.92);
  transform-origin: 50% 100%;
  filter: brightness(0.35) blur(3px);
  transition:
    opacity 0.55s ease-out 0.12s,
    transform 0.85s cubic-bezier(0.22, 1.35, 0.36, 1) 0.12s,
    filter 0.7s ease-out 0.12s;
  will-change: opacity, transform, filter;
}`;

/** Section N (1-based among the sections) has pounced in. */
const landed = (n: number) =>
  `${SECTION}:nth-of-type(${n}) { opacity: 1; transform: none; filter: none; }`;

export function PounceReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > section"));
    const style = document.createElement("style");
    const rules = [CROUCHED];
    const write = () => (style.textContent = rules.join("\n"));
    write();
    document.head.appendChild(style);
    // The first screen is already in view: don't make people wait for it.
    const targets = sections.slice(1);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          rules.push(landed(sections.indexOf(e.target as HTMLElement) + 1));
          io.unobserve(e.target);
        }
        write();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    for (const s of targets) io.observe(s);
    return () => {
      io.disconnect();
      style.remove();
    };
  }, []);
  return null;
}
