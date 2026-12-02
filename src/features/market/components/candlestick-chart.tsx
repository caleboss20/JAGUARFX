/**
 * Server-rendered candlestick chart (pure SVG, zero JavaScript).
 *
 * Used for static previews such as the homepage terminal. The interactive
 * chart on /trade (zoom, crosshair, indicators) will use TradingView
 * Lightweight Charts instead.
 *
 * Layout inside the SVG (like a real terminal):
 *   [ grid + candles + last-price line ][ price axis ]
 *   [ volume bars                      ][            ]
 *   [ time axis (UTC)                  ][            ]
 *
 * The SVG keeps its aspect ratio (no stretching), so text never distorts;
 * give its container the same aspect ratio (width / height).
 *
 * `width`/`height` set the drawing's internal size. Labels are a fixed 12
 * units tall, so a SMALLER internal size makes them relatively BIGGER:
 * use the default 900x500 for a desktop-size chart, and something like
 * 360x240 for a phone-size chart so its labels stay readable.
 */
import { cn } from "@/lib/utils";
import type { Candle } from "../types";

export const CHART_WIDTH = 900;
export const CHART_HEIGHT = 500;
const AXIS_WIDTH = 72; // right-hand price labels
const TIME_AXIS_HEIGHT = 26; // bottom time labels
const VOLUME_HEIGHT = 70; // volume bars above the time axis (desktop size)
const PAD_Y = 16;

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function CandlestickChart({
  candles,
  className,
  width = CHART_WIDTH,
  height = CHART_HEIGHT,
}: {
  candles: Candle[];
  className?: string;
  width?: number;
  height?: number;
}) {
  const CHART_W = width;
  const CHART_H = height;
  const compact = width < 600; // phone-size chart: fewer labels so they don't collide
  const plotWidth = CHART_W - AXIS_WIDTH;
  const plotBottom = CHART_H - TIME_AXIS_HEIGHT;
  const volumeHeight = compact ? 36 : VOLUME_HEIGHT;
  const priceBottom = plotBottom - volumeHeight;

  const highest = Math.max(...candles.map((c) => c.high));
  const lowest = Math.min(...candles.map((c) => c.low));
  const range = highest - lowest || 1;
  const maxVolume = Math.max(...candles.map((c) => c.volume)) || 1;

  /** Price -> Y pixel (higher price = closer to the top). */
  const y = (price: number) => PAD_Y + ((highest - price) / range) * (priceBottom - PAD_Y * 2);

  const slot = plotWidth / candles.length;
  const bodyWidth = Math.max(2, slot * 0.64);
  const last = candles.at(-1)!;
  const lastColor = last.close >= last.open ? "var(--color-profit)" : "var(--color-loss)";

  const levelCount = compact ? 4 : 6;
  const levels = Array.from(
    { length: levelCount },
    (_, i) => highest - (range * (i + 0.5)) / levelCount,
  );
  const fmtPrice = (p: number) =>
    p.toLocaleString("en-US", {
      minimumFractionDigits: p < 10 ? 4 : 2,
      maximumFractionDigits: p < 10 ? 4 : 2,
    });
  // A time label every ~1/6 of the chart.
  const timeEvery = Math.max(1, Math.round(candles.length / (compact ? 3 : 6)));

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className={cn("block h-full w-full", className)}
      role="img"
      aria-label="Bitcoin candlestick chart"
    >
      {/* Horizontal grid + price axis labels */}
      {levels.map((p) => (
        <g key={p}>
          <line x1={0} x2={plotWidth} y1={y(p)} y2={y(p)} stroke="white" strokeOpacity={0.05} />
          <text x={plotWidth + 8} y={y(p) + 4} fontSize={12} fill="white" fillOpacity={0.45}>
            {fmtPrice(p)}
          </text>
        </g>
      ))}

      {/* Vertical grid + time labels */}
      {candles.map((c, i) =>
        i % timeEvery === timeEvery - 1 ? (
          <g key={`t${c.time}`}>
            <line
              x1={i * slot + slot / 2}
              x2={i * slot + slot / 2}
              y1={0}
              y2={plotBottom}
              stroke="white"
              strokeOpacity={0.05}
            />
            <text
              x={i * slot + slot / 2}
              y={CHART_H - 8}
              fontSize={12}
              textAnchor="middle"
              fill="white"
              fillOpacity={0.45}
            >
              {timeFormat.format(c.time)}
            </text>
          </g>
        ) : null,
      )}

      {/* Separators: price axis and time axis */}
      <line x1={plotWidth} x2={plotWidth} y1={0} y2={CHART_H} stroke="white" strokeOpacity={0.1} />
      <line
        x1={0}
        x2={CHART_W}
        y1={plotBottom}
        y2={plotBottom}
        stroke="white"
        strokeOpacity={0.1}
      />

      {candles.map((c, i) => {
        const isUp = c.close >= c.open;
        const cx = i * slot + slot / 2;
        const color = isUp ? "var(--color-profit)" : "var(--color-loss)";
        const volHeight = (c.volume / maxVolume) * (volumeHeight - 6);

        return (
          <g key={c.time}>
            {/* Volume bar (faint) */}
            <rect
              x={cx - bodyWidth / 2}
              y={plotBottom - volHeight}
              width={bodyWidth}
              height={volHeight}
              fill={color}
              fillOpacity={0.22}
            />
            {/* Wick: high to low */}
            <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth={1.1} />
            {/* Body: open to close (at least 1px tall) */}
            <rect
              x={cx - bodyWidth / 2}
              y={y(Math.max(c.open, c.close))}
              width={bodyWidth}
              height={Math.max(1, Math.abs(y(c.open) - y(c.close)))}
              fill={color}
            />
          </g>
        );
      })}

      {/* Last price: dashed line + tag on the axis */}
      <line
        x1={0}
        x2={plotWidth}
        y1={y(last.close)}
        y2={y(last.close)}
        stroke={lastColor}
        strokeDasharray="3 3"
        strokeOpacity={0.9}
      />
      <rect
        x={plotWidth + 1}
        y={y(last.close) - 10}
        width={AXIS_WIDTH - 2}
        height={20}
        fill={lastColor}
      />
      <text x={plotWidth + 8} y={y(last.close) + 4} fontSize={12} fontWeight={600} fill="#0a0a0b">
        {fmtPrice(last.close)}
      </text>

      <text
        x={CHART_W - 8}
        y={CHART_H - 8}
        fontSize={11}
        textAnchor="end"
        fill="white"
        fillOpacity={0.35}
      >
        UTC
      </text>
    </svg>
  );
}
