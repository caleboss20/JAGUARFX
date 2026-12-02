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

/** Tickers that have a logo in /public/crypto. */
const LOGOS = new Set(["btc", "eth", "sol", "bnb", "xrp", "doge", "ada", "avax", "link", "ltc"]);

export function CoinBadge({ symbol, className }: { symbol: string; className?: string }) {
  const m = marketInfo(symbol);
  const ticker = (m?.displayName.split("/")[0] ?? symbol.replace(/USDT$/, "")).toLowerCase();

  if (LOGOS.has(ticker)) {
    return (
      <Image
        src={`/crypto/${ticker}.svg`}
        alt=""
        aria-hidden
        width={32}
        height={32}
        unoptimized // already tiny SVGs; nothing to optimise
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
