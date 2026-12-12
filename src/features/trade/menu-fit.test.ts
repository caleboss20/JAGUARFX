/** The right-click menu always fits the window and can be scrolled when tall. */
import { describe, expect, it } from "vitest";
import { fitMenu, MENU_MARGIN } from "./menu-fit";

const view = { viewWidth: 1000, viewHeight: 800, width: 256 };

describe("fitting a menu in the window", () => {
  it("opens below the mouse when it fits", () => {
    expect(fitMenu({ ...view, x: 100, y: 100, height: 300 })).toEqual({
      left: 100,
      top: 100,
      maxHeight: 800 - 2 * MENU_MARGIN,
    });
  });

  it("opens upward near the bottom", () => {
    expect(fitMenu({ ...view, x: 100, y: 700, height: 300 }).top).toBe(400);
  });

  it("a menu taller than the window is capped and scrolls, all of it reachable", () => {
    const fit = fitMenu({ ...view, x: 100, y: 300, height: 1200 });
    expect(fit.maxHeight).toBe(784);
    expect(fit.top).toBe(MENU_MARGIN);
    expect(fit.top + fit.maxHeight).toBeLessThanOrEqual(800 - MENU_MARGIN);
  });

  it("a menu that fits neither below nor above sits as low as it can", () => {
    const fit = fitMenu({ ...view, x: 100, y: 400, height: 600 });
    expect(fit.top).toBe(800 - MENU_MARGIN - 600);
  });

  it("keeps clear of the right edge", () => {
    expect(fitMenu({ ...view, x: 900, y: 100, height: 100 }).left).toBe(1000 - 256 - MENU_MARGIN);
  });
});
