/**
 * Round country flags for currencies (USD, EUR, JPY...), and two overlapping
 * flags for a forex pair (EUR/USD), like TradingView's watchlist.
 *
 * Flags: circle-flags by HatScripts (MIT), copied into /public/flags/<cc>.svg.
 * Real images, because Windows shows flag emojis as plain letters ("US").
 */
import { cn } from "@/lib/utils";

const COUNTRY: Record<string, string> = {
  USD: "us",
  EUR: "eu",
  GBP: "gb",
  JPY: "jp",
  AUD: "au",
  NZD: "nz",
  CAD: "ca",
  CHF: "ch",
  CNY: "cn",
};

export const hasFlag = (currency: string) => currency.toUpperCase() in COUNTRY;

/** One currency's flag; a grey globe-ish dot for world events ("All"). */
export function CurrencyFlag({ currency, className }: { currency: string; className?: string }) {
  const cc = COUNTRY[currency.toUpperCase()];
  if (!cc)
    return (
      <span
        aria-hidden
        className={cn(
          "bg-foreground/10 text-muted grid size-5 shrink-0 place-items-center rounded-full text-[7px] font-bold",
          className,
        )}
      >
        ALL
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny local SVGs
    <img
      src={`/flags/${cc}.svg`}
      alt=""
      aria-hidden
      className={cn("size-5 shrink-0 rounded-full", className)}
    />
  );
}

/** Two flags, the first one in front and up-left: EUR/USD, USD/JPY. */
export function PairFlags({
  base,
  quote,
  className,
}: {
  base: string;
  quote: string;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("relative block size-8 shrink-0", className)}>
      <CurrencyFlag currency={quote} className="absolute right-0 bottom-0 size-[68%]" />
      <CurrencyFlag
        currency={base}
        className="ring-surface absolute top-0 left-0 size-[68%] ring-[1.5px]"
      />
    </span>
  );
}
