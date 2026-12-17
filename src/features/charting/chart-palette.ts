/** Jaguar's colours for things painted on a canvas, which can't read CSS variables. */

/** "#16a34a" + 0.4 -> "rgba(22, 163, 74, 0.4)" (the canvas needs real colours). */
export function withAlpha(hex: string, alpha: number) {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Is this "#rrggbb" colour dark (text on it should be light)? Other formats: false. */
export function isDarkColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  // Perceived brightness (ITU-R BT.601), 0-255.
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

/**
 * The palette for candles on a background you chose for the chart. Black and
 * white candles take their ink from the chart, not the app's light or dark
 * theme: pure black on a light chart (like TradingView), white on a dark one.
 * Without a chosen background (null) the app's own colours are kept.
 */
export function onBackground<P extends { surface: string; foreground: string }>(
  p: P,
  background: string | null,
): P {
  if (!background) return p;
  return { ...p, surface: background, foreground: isDarkColor(background) ? "#ffffff" : "#000000" };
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
