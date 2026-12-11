/** Jaguar's look for the Vela chart: our design tokens, turned into a Vela theme. */
import type { createTheme as CreateTheme } from "@luxalgo/vela";

/** `el` decides the theme: the tokens change with <html class="dark">. */
export function jaguarTheme(createTheme: typeof CreateTheme, el: HTMLElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const dark = document.documentElement.classList.contains("dark");
  return createTheme({
    base: dark ? "dark" : "light",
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
    tokens: {
      // Text on amber is always white in Jaguar.
      "fg-on-fill": "#ffffff",
      // Vela's menus and floating bars look like ours: our surface and border,
      // our corners, and a light shadow instead of a dark cloud.
      "surface-overlay": v("--color-surface"),
      "surface-elev": v("--color-surface"),
      shadow: dark ? "0 4px 14px rgb(0 0 0 / 0.35)" : "0 4px 14px rgb(15 23 42 / 0.08)",
      "shadow-dialog": dark ? "0 10px 30px rgb(0 0 0 / 0.45)" : "0 10px 30px rgb(15 23 42 / 0.12)",
      "radius-sm": v("--radius-sm"),
      "radius-md": v("--radius-md"),
      "radius-lg": v("--radius-lg"),
    },
  });
}
