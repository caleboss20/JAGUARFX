"use client";
/**
 * The navbar's outer <header>. Transparent while the page is at the very top
 * over the hero, then turns into a blurred black bar as soon as the user scrolls.
 *
 * Kept as a tiny Client Component that only owns this one piece of state;
 * everything inside it (logo, links, buttons) is still rendered on the server
 * and passed in as `children`.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function HeaderShell({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll(); // set the right state on load (e.g. after a refresh mid-page)
    // passive: tells the browser we never call preventDefault, so scrolling stays smooth
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-300",
        scrolled
          ? "border-foreground/[0.06] bg-background/75 border-b backdrop-blur-xl"
          : "border-b border-transparent bg-transparent",
      )}
    >
      {children}
    </header>
  );
}
