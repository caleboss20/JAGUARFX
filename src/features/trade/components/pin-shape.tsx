/**
 * The drawing of one pin: a pushpin, a flag or a marker, with its number. Its tip is the exact
 * spot, at the middle of the bottom edge. A light edge and a dark one around it keep it clear on
 * any candle, in light and dark.
 */
import { PIN_COLOURS, type PinLook } from "@/features/charting/pin-look";

/** Everything is drawn in this box; the tip is at (WIDTH / 2, HEIGHT). */
const WIDTH = 44;
const HEIGHT = 48;
const [TIP_X, TIP_Y] = [WIDTH / 2, HEIGHT - 1];

export function PinDrawing({
  look,
  number,
  isBelow = false,
  isOpen = false,
  className,
}: {
  look: PinLook;
  /** Left out in the picker. */
  number?: number;
  /** Hangs under its spot and points up. */
  isBelow?: boolean;
  isOpen?: boolean;
  className?: string;
}) {
  const { fill, shade, ink } = PIN_COLOURS.find((c) => c.id === look.colour) ?? PIN_COLOURS[0];
  const { outline, parts, at, badge } = SHAPES[look.shape];
  // Turned round its own middle for a pin from below; the number is drawn apart and stays upright.
  const turn = isBelow ? `rotate(180 ${TIP_X} ${HEIGHT / 2})` : undefined;
  const [x, y] = isBelow ? [WIDTH - at[0], HEIGHT - at[1]] : at;
  return (
    <svg
      aria-hidden
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={className}
      style={{ overflow: "visible", filter: "drop-shadow(0 1.5px 2px rgb(0 0 0 / 0.35))" }}
    >
      <g transform={turn} strokeLinejoin="round" strokeLinecap="round">
        {isOpen && (
          <path d={outline} fill="none" stroke="var(--color-foreground)" strokeWidth={8} />
        )}
        <path d={outline} fill="#fff" stroke="#fff" strokeWidth={4.5} />
        {parts.map(({ d, isShade, line }) =>
          line ? (
            <path key={d} d={d} fill="none" stroke={shade} strokeWidth={line} />
          ) : (
            <path key={d} d={d} fill={isShade ? shade : fill} />
          ),
        )}
      </g>
      {number !== undefined && (
        <>
          {badge && <circle cx={x} cy={y} r={8.5} fill="#fff" stroke={shade} strokeWidth={1.5} />}
          <text
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={badge ? 11 : 13}
            fontWeight={700}
            fill={badge ? "#17151f" : ink}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {number}
          </text>
        </>
      )}
    </svg>
  );
}

type Part = { d: string; isShade?: boolean; line?: number };

/** `at`: where the number goes; `badge`: on a small white disc, because the shape is too slim. */
const SHAPES: Record<
  PinLook["shape"],
  { outline: string; parts: Part[]; at: [number, number]; badge: boolean }
> = {
  // Leaning like one pushed into a board: cap, body, collar and needle.
  pushpin: {
    outline:
      "M22 47 25.6 32.6 33.5 34.7 34.6 30.6 30.4 26.2 33 16.4 36.2 14.9 37 11.8 21.6 7.7 20.8 10.8 22.8 13.7 20.2 23.5 14.4 25.2 13.3 29.3 21.6 31.5Z",
    parts: [
      { d: "M23.6 32 22 47", line: 2.4 },
      { d: "M20.8 10.8 21.6 7.7 37 11.8 36.2 14.9Z" },
      { d: "M22.8 13.7 33 16.4 30.4 26.2 20.2 23.5Z", isShade: true },
      { d: "M14.4 25.2 20.2 23.5 30.4 26.2 34.6 30.6 33.5 34.7 13.3 29.3Z" },
    ],
    at: [12, 12],
    badge: true,
  },
  flag: {
    outline: "M22 47V6M22 6H41L36.5 14 41 22H22Z",
    parts: [{ d: "M22 47V6", line: 3 }, { d: "M22 6H41L36.5 14 41 22H22Z" }],
    at: [30, 14.4],
    badge: false,
  },
  marker: {
    outline: "M22 47C22 47 35 32 35 19.5A13 13 0 1 0 9 19.5C9 32 22 47 22 47Z",
    parts: [{ d: "M22 47C22 47 35 32 35 19.5A13 13 0 1 0 9 19.5C9 32 22 47 22 47Z" }],
    at: [22, 20],
    badge: false,
  },
};

/** Puts the tip of a drawing exactly on the top left corner of its parent. */
export const tipStyle = (isBelow: boolean) => ({
  position: "absolute" as const,
  left: -TIP_X,
  top: isBelow ? TIP_Y - HEIGHT : -TIP_Y,
});
