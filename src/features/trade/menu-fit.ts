/**
 * Where a pop-up menu opened at the mouse goes so all of it can be reached:
 * kept inside the window with a margin, opened upward or leftward near the
 * edges, and never taller than the window (taller menus scroll inside). Pure:
 * tested in menu-fit.test.ts; used by the chart's right-click menu.
 */

/** Space kept between the menu and the window edge (px). */
export const MENU_MARGIN = 8;

export function fitMenu(input: {
  x: number;
  y: number;
  width: number;
  /** The menu's full height, before any limit. */
  height: number;
  viewWidth: number;
  viewHeight: number;
}): { left: number; top: number; maxHeight: number } {
  const { x, y, width, viewWidth, viewHeight } = input;
  const maxHeight = Math.max(0, viewHeight - 2 * MENU_MARGIN);
  const height = Math.min(input.height, maxHeight);
  const left = Math.max(MENU_MARGIN, Math.min(x, viewWidth - width - MENU_MARGIN));
  // Below the mouse if it fits, else above it, else as low as it can go and still fit.
  const below = y + height <= viewHeight - MENU_MARGIN;
  const above = y - height >= MENU_MARGIN;
  const top = below ? y : above ? y - height : viewHeight - MENU_MARGIN - height;
  return { left, top: Math.max(MENU_MARGIN, top), maxHeight };
}
