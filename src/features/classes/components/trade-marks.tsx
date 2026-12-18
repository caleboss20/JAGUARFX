/**
 * How much of an assignment is done. One mark for each trade while they can be
 * counted at a glance; a long assignment (up to 100) gets one bar that fills.
 * The words beside it always say the number.
 */
import { cn } from "@/lib/utils";

/** More marks than this get too thin to tell apart, on the narrow class card above all. */
const MOST_MARKS = 12;

/** Amber stripes: green would read as profit. */
const STRIPES =
  "bg-brand/25 bg-[repeating-linear-gradient(115deg,var(--color-brand)_0_3px,transparent_3px_7px)]";
const EMPTY = "bg-foreground/8";

export function TradeMarks({
  done,
  asked,
  className,
}: {
  done: number;
  asked: number;
  className?: string;
}) {
  // Spans, because it also sits inside a link.
  if (asked > MOST_MARKS)
    return (
      <span aria-hidden className={cn("flex overflow-hidden rounded-md", EMPTY, className)}>
        <span
          className={cn("rounded-md", STRIPES)}
          style={{ width: `${Math.min(100, (done / asked) * 100)}%` }}
        />
      </span>
    );
  return (
    <span aria-hidden className={cn("flex gap-1", className)}>
      {Array.from({ length: asked }, (_, i) => (
        <span key={i} className={cn("flex-1 rounded-md", i < done ? STRIPES : EMPTY)} />
      ))}
    </span>
  );
}
