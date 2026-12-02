"use client";
/**
 * Smooth scrolling for the marketing site, powered by Lenis
 * (https://github.com/darkroomengineering/lenis), the library most premium
 * landing pages use.
 *
 * Why: a mouse wheel scrolls in jumps of ~100px. Lenis turns those jumps into
 * one continuous, eased glide, so the scroll-driven 3D animations in
 * globals.css play smoothly and evenly instead of stepping.
 *
 * In-page links (the hero's "Scroll" arrow, "/#features"...) glide to their
 * target with a calm ease-in-out instead of jumping. We handle those clicks
 * ourselves: if the browser (or Next's <Link>) jumped natively, Lenis would
 * then pull the page back to where IT thought the scroll was: a jarring jolt.
 *
 * Only used in the (marketing) layout: inside the trading platform, scrolling
 * should stay instant and precise. Renders nothing.
 */
import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

/** Slow start, slow end: feels calm, never startling. */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Room for the fixed 64px navbar when landing on a section. */
const NAVBAR_OFFSET = -64;

export function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true, // Lenis runs its own requestAnimationFrame loop
      lerp: 0.085, // how quickly scroll catches up to the wheel (lower = smoother, heavier)
      // Smoothing only changes HOW the page moves when the user scrolls; it adds
      // no motion of its own, so we keep it even when "reduce motion" is on.
      respectReducedMotion: false,
    });

    const onClick = (event: MouseEvent) => {
      // Let modified clicks (new tab, etc.) behave normally.
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;

      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href*='#']");
      if (!link) return;

      const url = new URL(link.href);
      const samePage = url.origin === location.origin && url.pathname === location.pathname;
      const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!samePage || !target) return;

      // Take over the click (capture phase, so this runs before <Link> handles it).
      event.preventDefault();
      event.stopPropagation();
      lenis.scrollTo(target, { offset: NAVBAR_OFFSET, duration: 1.6, easing: easeInOutCubic });
      history.replaceState(null, "", url.hash); // keep the URL shareable (/#features)
    };

    document.addEventListener("click", onClick, { capture: true });
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      lenis.destroy(); // remove listeners when leaving the marketing pages
    };
  }, []);

  return null;
}
