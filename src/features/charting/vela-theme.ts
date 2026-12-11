/** Jaguar's look for the Vela chart: our design tokens, turned into a Vela theme. */
import type { createTheme as CreateTheme } from "@luxalgo/vela";

/** `el` decides the theme: the tokens change with <html class="dark">. */
export function jaguarTheme(createTheme: typeof CreateTheme, el: HTMLElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return createTheme({
    base: document.documentElement.classList.contains("dark") ? "dark" : "light",
    colors: {
      background: v("--color-surface"),
      text: v("--color-foreground"),
      grid: v("--color-border"),
      border: v("--color-border"),
      up: v("--color-profit"),
      down: v("--color-loss"),
    },
    accent: v("--color-brand"),
    font: css.fontFamily,
    // Text on amber is always white in Jaguar.
    tokens: { "fg-on-fill": "#ffffff" },
  });
}
