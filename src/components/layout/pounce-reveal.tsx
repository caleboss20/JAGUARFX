"use client";
/**
 * Each homepage section moves in like a jaguar: it waits low and still
 * (crouched, a little to the side, half in shadow), then pounces into place
 * with a quick spring that overshoots a touch and settles (styles:
 * `.pounce` in globals.css).
 *
 * Works on the sections already on the page, so sections need no changes.
 * Nothing is hidden with "reduce motion" on, or before this script runs.
 */
import { useEffect } from "react";

export function PounceReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > section"));
    // The first screen is already in view: don't make people wait for it.
    const targets = sections.slice(1);
    for (const s of targets) s.classList.add("pounce");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("pounce-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    for (const s of targets) io.observe(s);
    return () => {
      io.disconnect();
      for (const s of targets) s.classList.remove("pounce", "pounce-in");
    };
  }, []);
  return null;
}
