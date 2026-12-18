/**
 * Results added up over time, in R: the line climbs when students make more
 * than they risk. One neutral line; green and red stay on the numbers.
 */
import { cn } from "@/lib/utils";
import { BarLabel, isLabelled } from "../../shared/components/trade-bars";
import { rText, resultColour } from "../../shared/components/words";

export type ResultPoint = { key: string; label: string; runningR: number };

const PLOT_HEIGHT = 154;

export function ResultLine({ points }: { points: ResultPoint[] }) {
  const values = [0, ...points.map((p) => p.runningR)];
  const top = Math.max(...values);
  const bottom = Math.min(...values);
  // Everyone flat at 0 still needs some height to be drawn in.
  const span = top - bottom || 1;
  const y = (r: number) => ((top - r) / span) * 100;
  const x = (i: number) => ((i + 0.5) / points.length) * 100;

  return (
    <div className="tabular">
      <div className="relative" style={{ height: PLOT_HEIGHT }}>
        <span
          aria-hidden
          className="border-foreground/20 text-muted absolute inset-x-0 border-t border-dashed text-right text-[12px]"
          style={{ top: `${y(0)}%` }}
        >
          <span className="absolute right-0 bottom-0.5">0</span>
        </span>
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polyline
            points={points.map((p, i) => `${x(i)},${y(p.runningR)}`).join(" ")}
            fill="none"
            stroke="var(--color-foreground)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ul className="absolute inset-0 flex">
          {points.map((p, i) => (
            <li key={p.key} className="group relative flex-1">
              <span className="sr-only">
                {p.label}: {rText(p.runningR)} in total
              </span>
              <span
                aria-hidden
                className={cn(
                  "bg-foreground ring-background absolute left-1/2 size-2 -translate-1/2 rounded-full ring-2 group-hover:opacity-100",
                  // The latest is always marked; the others show under the pointer.
                  i < points.length - 1 && "opacity-0",
                )}
                style={{ top: `${y(p.runningR)}%` }}
              />
              <span
                aria-hidden
                className="bg-foreground text-background pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap group-hover:block"
              >
                {p.label}: {rText(p.runningR)} in total
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex">
        {points.map((p, i) => (
          <div key={p.key} className="min-w-0 flex-1 text-center">
            <BarLabel text={p.label} hidden={!isLabelled(i, points.length)} />
          </div>
        ))}
      </div>
      <p className="text-muted mt-4 text-[12.5px]">
        Total so far:{" "}
        <span className={cn("font-semibold", resultColour(points.at(-1)?.runningR ?? 0))}>
          {rText(points.at(-1)?.runningR ?? 0)}
        </span>
        . 1R is what they risked on a trade.
      </p>
    </div>
  );
}
