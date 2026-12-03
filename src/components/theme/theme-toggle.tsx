"use client";
/**
 * Sun/moon button that switches between the light (default) and dark theme.
 *
 * The theme is just a `dark` class on <html>: all colours are CSS variables
 * that `.dark` overrides (see globals.css). The choice is saved in
 * localStorage, and PREFS_SCRIPT (prefs-script.ts, rendered in the root layout's <head>)
 * re-applies it before the first paint, so the page never flashes the wrong theme.
 */
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

import { THEME_STORAGE_KEY as STORAGE_KEY } from "./prefs-script";

// Subscribe to <html class> changes so every toggle on the page stays in sync.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const getIsDark = () => document.documentElement.classList.contains("dark");
const getServerIsDark = () => false; // server HTML is always light; the script fixes it pre-paint

/** Is the dark theme on? (re-renders when it changes) */
export function useIsDark() {
  return useSyncExternalStore(subscribe, getIsDark, getServerIsDark);
}

/** Switch light <-> dark and remember it. */
export function toggleTheme() {
  const next = !getIsDark();
  document.documentElement.classList.toggle("dark", next);
  try {
    localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
  } catch {
    // Private mode / blocked storage: the switch still works for this visit.
  }
}

export function ThemeToggle({ className }: { className?: string }) {
  const isDark = useIsDark();
  const toggle = toggleTheme;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "text-foreground hover:bg-foreground/10 grid size-10 place-items-center rounded-full transition-colors",
        className,
      )}
    >
      {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}
