/**
 * Students' assignment trades over the last week: one bar a day, the trades
 * that broke a rule on top. Amber means a broken rule, never a loss.
 */
import { cn } from "@/lib/utils";
import type { TradeDay } from "../mentor-dashboard";

const PLOT_HEIGHT = 132;
/** Room above the tallest bar for its number. */
const NUMBER_HEIGHT = 22;
const weekday = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const dayText = (d: TradeDay) => {
  const total = d.clean + d.broken;
  return `${total} ${total === 1 ? "trade" : "trades"}, ${d.broken} broke a rule`;
};

export function WeekChart({ days }: { days: TradeDay[] }) {
  const most = Math.max(1, ...days.map((d) => d.clean + d.broken));
  const height = (n: number) => (n / most) * PLOT_HEIGHT;
  return (
    <div>
      <ul className="tabular flex">
        {days.map((d) => (
          <li key={d.date} className="group relative flex-1 text-center">
            <span className="sr-only">
              {weekday(d.date)}: {dayText(d)}
            </span>
            <span
              aria-hidden
              className="bg-foreground text-background pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap group-hover:block"
            >
              {dayText(d)}
            </span>
            <span
              aria-hidden
              className="mx-auto flex w-7 flex-col justify-end gap-0.5"
              style={{ height: PLOT_HEIGHT + NUMBER_HEIGHT }}
            >
              {d.clean + d.broken > 0 && (
                <span className="text-muted pb-0.5 text-[12px]">{d.clean + d.broken}</span>
              )}
              {d.broken > 0 && (
                <span
                  className="bg-brand block rounded-t-sm"
                  style={{ height: height(d.broken) }}
                />
              )}
              {d.clean > 0 && (
                <span
                  className={cn("bg-foreground/75 block", d.broken === 0 && "rounded-t-sm")}
                  style={{ height: height(d.clean) }}
                />
              )}
            </span>
            <span aria-hidden className="border-border text-muted block border-t pt-2 text-[12px]">
              {weekday(d.date)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-4 flex gap-5 text-[12.5px]">
        <span className="flex items-center gap-2">
          <span aria-hidden className="bg-foreground/75 size-2.5 rounded-sm" /> Kept the rules
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="bg-brand size-2.5 rounded-sm" /> Broke a rule
        </span>
      </p>
    </div>
  );
}
