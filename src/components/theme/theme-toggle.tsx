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
  setTheme(next);
}

/** Switch to dark (true) or light (false) and remember it. */
export function setTheme(dark: boolean) {
  const next = dark;
  document.documentElement.classList.toggle("dark", next);
  document.documentElement.classList.toggle("light", !next);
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

/*
 * The public site (homepage, sign up, log in) is dark unless light was picked
 * ON PURPOSE (<html class="light">), like EquityEdge. This button reads and
 * sets that, and keeps the app's theme in step with it.
 */
const getIsLight = () => document.documentElement.classList.contains("light");
const getServerIsLight = () => false;

export function SiteThemeToggle({ className }: { className?: string }) {
  const isLight = useSyncExternalStore(subscribe, getIsLight, getServerIsLight);
  return (
    <button
      type="button"
      onClick={() => setTheme(isLight)}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      title={isLight ? "Dark mode" : "Light mode"}
      className={cn(
        "text-foreground border-foreground/[0.06] bg-foreground/[0.04] hover:bg-foreground/[0.08] grid size-11 place-items-center rounded-xl border transition-colors",
        className,
      )}
    >
      {isLight ? <Moon className="size-5" /> : <Sun className="size-5" />}
    </button>
  );
}
