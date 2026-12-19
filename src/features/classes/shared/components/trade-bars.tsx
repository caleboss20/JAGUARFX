/**
 * How many trades kept the rules and how many broke one: a bar for each day,
 * week or month. Amber means a broken rule, never a loss.
 *
 * Given `onPick`, each bar is a button: pressing it picks that day and the page
 * lists its trades underneath (bar-trades.tsx), so a number always leads to the
 * trades behind it (the founder, 19 Dec 2026).
 */
import { cn } from "@/lib/utils";

export type TradeBar = { key: string; label: string; clean: number; broken: number };

const PLOT_HEIGHT = 132;
/** Room above the tallest bar for its number. */
const NUMBER_HEIGHT = 22;

const barText = ({ clean, broken }: TradeBar) => {
  const total = clean + broken;
  return `${total} ${total === 1 ? "trade" : "trades"}, ${broken} broke a rule`;
};

/** Drawn with plain elements: a few dozen bars don't need a chart library. */
export function TradeBars({
  bars,
  picked,
  onPick,
}: {
  bars: TradeBar[];
  /** The bar whose trades are listed. */
  picked?: string;
  /** Picks a bar, or none when the picked one is pressed again. */
  onPick?: (key: string | null) => void;
}) {
  const most = Math.max(1, ...bars.map((b) => b.clean + b.broken));
  const height = (n: number) => (n / most) * PLOT_HEIGHT;
  return (
    <div>
      <ul className="tabular flex">
        {bars.map((b, i) => (
          <li
            key={b.key}
            className={cn(
              "group relative min-w-0 flex-1 text-center transition-opacity",
              // Once one is picked, the others step back.
              picked && picked !== b.key && "opacity-40",
            )}
          >
            <Pressable
              bar={b}
              isPicked={picked === b.key}
              onPress={onPick && (() => onPick(picked === b.key ? null : b.key))}
            >
              <span className="sr-only">
                {b.label}: {barText(b)}
              </span>
              <span
                aria-hidden
                className="bg-foreground text-background pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap group-hover:block"
              >
                {b.label}: {barText(b)}
              </span>
              <span
                aria-hidden
                className="mx-auto flex w-full max-w-7 flex-col justify-end gap-0.5 px-0.5"
                style={{ height: PLOT_HEIGHT + NUMBER_HEIGHT }}
              >
                {b.clean + b.broken > 0 && (
                  <span className="text-muted pb-0.5 text-[12px]">{b.clean + b.broken}</span>
                )}
                {b.broken > 0 && (
                  <span
                    className="bg-brand block rounded-t-sm"
                    style={{ height: height(b.broken) }}
                  />
                )}
                {b.clean > 0 && (
                  <span
                    className={cn("bg-foreground/75 block", b.broken === 0 && "rounded-t-sm")}
                    style={{ height: height(b.clean) }}
                  />
                )}
              </span>
              <BarLabel text={b.label} hidden={!isLabelled(i, bars.length)} />
            </Pressable>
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

/** A button when the bar can be picked and has trades; otherwise just the bar. */
function Pressable({
  bar,
  isPicked,
  onPress,
  children,
}: {
  bar: TradeBar;
  isPicked: boolean;
  onPress?: () => void;
  children: React.ReactNode;
}) {
  if (!onPress || bar.clean + bar.broken === 0) return <>{children}</>;
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      aria-label={`${bar.label}: ${barText(bar)}. ${isPicked ? "Hide" : "Show"} these trades`}
      onClick={onPress}
      className="hover:bg-foreground/[0.04] block w-full cursor-pointer rounded-lg"
    >
      {children}
    </button>
  );
}

/** Up to this many labels fit side by side. */
const MOST_LABELS = 7;

/** With many bars only some are named, counted back from the latest. */
export const isLabelled = (index: number, count: number) =>
  (count - 1 - index) % Math.ceil(count / MOST_LABELS) === 0;

export function BarLabel({ text, hidden }: { text: string; hidden: boolean }) {
  return (
    <span
      aria-hidden
      className="border-border text-muted block border-t pt-2 text-[12px] whitespace-nowrap"
    >
      {/* Wider than its bar when the ones beside it have no name */}
      <span className="flex h-4 justify-center">{!hidden && <span>{text}</span>}</span>
    </span>
  );
}
