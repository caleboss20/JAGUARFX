/**
 * The Jaguar brand mark: "the claw rally".
 *
 * Three claw slashes that climb from left to right like a rising chart:
 * the jaguar's strength, and a market rally. Each slash is taller and
 * brighter than the last (40% -> 70% -> 100% opacity), so the mark reads as
 * momentum building.
 *
 * Inline SVG (not an image file) so it is razor-sharp at any size, loads with
 * the page, and its color comes from CSS: it draws in `currentColor`, so
 * `className="text-brand"` (the default) or `text-foreground` both work.
 *
 * Geometry is on a 64x64 grid. The same shapes are used for the browser-tab
 * icon in src/app/icon.svg; keep the two in sync if the mark changes.
 */
import { cn } from "@/lib/utils";

/** Each slash: start (bottom) and end (top) point, plus opacity. */
const SLASHES = [
  { x1: 10, y1: 54, x2: 20, y2: 36, opacity: 0.4 },
  { x1: 26, y1: 56, x2: 38, y2: 24, opacity: 0.7 },
  { x1: 42, y1: 58, x2: 56, y2: 8, opacity: 1 },
] as const;

export function JaguarMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={cn("text-brand size-8 shrink-0", className)}
      // Decorative by default (the wordmark next to it says "jaguar");
      // pass `title` when the mark is used on its own.
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {SLASHES.map(({ opacity, ...line }) => (
        <line
          key={line.x1}
          {...line}
          stroke="currentColor"
          strokeOpacity={opacity}
          strokeWidth={8}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
