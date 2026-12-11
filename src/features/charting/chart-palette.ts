/** Jaguar's colours for things painted on a canvas, which can't read CSS variables. */

/** "#16a34a" + 0.4 -> "rgba(22, 163, 74, 0.4)" (the canvas needs real colours). */
export function withAlpha(hex: string, alpha: number) {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Our design tokens, resolved to real colour values for the canvas. */
export function readPalette(el: HTMLElement) {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    surface: v("--color-surface"),
    foreground: v("--color-foreground"),
    muted: v("--color-muted"),
    border: v("--color-border"),
    profit: v("--color-profit"),
    loss: v("--color-loss"),
    brand: v("--color-brand"),
  };
}

/** Take-profit lines are blue, so they never blend in with green candles. */
export const TP_BLUE = "#2962ff";
