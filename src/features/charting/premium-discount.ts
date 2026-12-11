/**
 * Premium & discount, as a Vela drawing tool.
 *
 * Two fixes over the tool on the old chart:
 *   - the shaded areas let clicks through, so a trend line under the box can
 *     be selected, moved and deleted. Grab the box by its lines.
 *   - on a small timeframe, where the box is bigger than the screen, the
 *     shading fades to a hint and only the levels stay, so the candles are
 *     still easy to read.
 */
import type { DrawingDefinition } from "@luxalgo/vela/plugin";

export const PREMIUM_DISCOUNT = "jaguar.premium-discount";

export const premiumDiscount: DrawingDefinition = {
  type: PREMIUM_DISCOUNT,
  label: "Premium & discount",
  group: "shapes",
  anchors: 2,
  style: { lineWidth: 1 },
  shapes: (c) => {
    const [a, b] = c.points;
    if (!a || !b) return [];
    const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const [top, bottom] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    const mid = (top + bottom) / 2;
    // How much of the screen the box would cover.
    const seen = (from: number, to: number, size: number) =>
      Math.max(0, Math.min(to, size) - Math.max(from, 0)) / size;
    const cover = seen(x1, x2, c.width) * seen(top, bottom, c.height);
    const opacity = cover > 0.5 ? 0.03 : 0.12;
    // Labels stay on screen even when the box's corner isn't.
    const labelX = Math.min(Math.max(x1, 0), c.width) + 6;
    const line = (y: number) => ({
      kind: "line" as const,
      from: [x1, y] as const,
      to: [x2, y] as const,
    });
    const label = (text: string, y: number, color: string) => ({
      kind: "text" as const,
      at: [labelX, y] as const,
      text,
      color,
      size: 11,
      align: "left" as const,
      baseline: "middle" as const,
      hit: false,
    });
    const area = (from: number, to: number, color: string) => ({
      kind: "rect" as const,
      from: [x1, from] as const,
      to: [x2, to] as const,
      stroke: null,
      fill: color,
      opacity,
      hit: false,
    });
    const onScreen = x2 > 0 && x1 < c.width;
    return [
      area(top, mid, c.theme.down),
      area(mid, bottom, c.theme.up),
      line(top),
      { ...line(mid), stroke: { dash: "dashed" as const } },
      line(bottom),
      ...(onScreen
        ? [
            label("Premium", top + 10, c.theme.down),
            label("50%", mid - 8, c.theme.text),
            label("Discount", bottom - 10, c.theme.up),
          ]
        : []),
    ];
  },
};
