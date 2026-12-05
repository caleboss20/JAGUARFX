/**
 * Round logo for a market (BTC, ETH, SOL...), shown in the market picker,
 * the positions tables and anywhere else a coin is listed.
 *
 * Logos: SVGs from the open-source `cryptocurrency-icons` package (CC0,
 * free to use), copied into /public/crypto/<ticker>.svg. Adding a market?
 * Copy its SVG there too. Markets without a logo fall back to a coloured
 * badge with the ticker letters.
 */
import Image from "next/image";
import { cn } from "@/lib/utils";
import { marketInfo } from "../symbols";
import { hasFlag, PairFlags } from "./flag";

/** Tickers that have a logo in /public/crypto. */
const LOGOS = new Set(["btc", "eth", "sol", "bnb", "xrp", "doge", "ada", "avax", "link", "ltc"]);

export function CoinBadge({ symbol, className }: { symbol: string; className?: string }) {
  const m = marketInfo(symbol);
  const ticker = (m?.displayName.split("/")[0] ?? symbol.replace(/USDT$/, "")).toLowerCase();

  // Gold: a gold bar (rendered in 3D like Jaguar's other objects).
  if (symbol === "XAU_USD") return <GoldBar className={className} />;

  // Forex pairs: two overlapping country flags (EUR/USD).
  const [base, quote] = m?.kind === "forex" ? m.displayName.split("/") : [];
  if (base && quote && hasFlag(base) && hasFlag(quote)) {
    return <PairFlags base={base} quote={quote} className={cn("size-5", className)} />;
  }

  if (LOGOS.has(ticker)) {
    return (
      <Image
        src={`/crypto/${ticker}.svg`}
        alt=""
        aria-hidden
        width={32}
        height={32}
        unoptimized // already tiny SVGs; nothing to optimise
        loading="eager" // tiny; lazy loading left icons blank further down long lists
        className={cn("size-5 shrink-0 rounded-full", className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full text-[8px] font-bold tracking-tight text-white",
        className,
      )}
      style={{ backgroundColor: m?.color ?? "var(--color-muted)" }}
    >
      {ticker.toUpperCase().slice(0, 4)}
    </span>
  );
}

/** The gold bar badge, used for gold everywhere on the platform. */
export function GoldBar({ className }: { className?: string }) {
  return (
    <Image
      src="/markets/gold-bar.webp"
      alt=""
      aria-hidden
      width={160}
      height={111}
      unoptimized // tiny already
      loading="eager"
      className={cn("size-5 shrink-0 object-contain", className)}
    />
  );
}
