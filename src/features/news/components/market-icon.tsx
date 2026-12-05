/**
 * One round icon for anything the News page lists: a coin logo (BTC), a
 * country flag (USD), two flags for a forex pair (EUR_USD), a company logo
 * (AAPL), an index badge (SPX) or a commodity (GOLD).
 *
 * Company logos: Simple Icons (CC0), /public/logos/<name>.svg, drawn white on
 * the company's colour with a CSS mask so one black SVG serves any colour.
 * Commodities: real photos (CC0, Wikimedia Commons) in /public/commodities.
 */
import { GoldBar } from "@/features/market/components/coin-badge";
import { cn } from "@/lib/utils";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { CurrencyFlag, hasFlag, PairFlags } from "@/features/market/components/flag";
import { WATCHLIST } from "../quotes";

const LOGOS: Record<string, { file: string; bg: string }> = {
  AAPL: { file: "apple", bg: "#111111" },
  MSFT: { file: "microsoft", bg: "#2f6fde" },
  NVDA: { file: "nvidia", bg: "#76b900" },
  TSLA: { file: "tesla", bg: "#e31937" },
  AMZN: { file: "amazon", bg: "#232f3e" },
  GOOGL: { file: "google", bg: "#4285f4" },
  META: { file: "meta", bg: "#0866ff" },
  NFLX: { file: "netflix", bg: "#111111" },
};

const BADGES: Record<string, { text: string; bg: string }> = {
  SPX: { text: "500", bg: "#e5484d" },
  NDX: { text: "100", bg: "#2f6fde" },
  DJI: { text: "30", bg: "#0ea5c6" },
  VIX: { text: "VIX", bg: "#7c3aed" },
  DXY: { text: "$", bg: "#16a34a" },
};

const PHOTOS: Record<string, string> = { GOLD: "gold", SILVER: "silver", OIL: "oil" };

export function MarketIcon({ id, className }: { id: string; className?: string }) {
  const size = cn("size-6 shrink-0", className);
  const watch = WATCHLIST.find((w) => w.id === id);

  if (watch?.group === "forex" || /^[A-Z]{3}_[A-Z]{3}$/.test(id)) {
    const [base, quote] = id.split("_");
    if (hasFlag(base) && hasFlag(quote))
      return <PairFlags base={base} quote={quote} className={size} />;
  }
  if (!watch && hasFlag(id)) return <CurrencyFlag currency={id} className={size} />;

  const logo = LOGOS[id];
  if (logo)
    return (
      <span
        aria-hidden
        className={cn("grid place-items-center rounded-full", size)}
        style={{ background: logo.bg }}
      >
        <span
          className="block size-[52%] bg-white"
          style={{
            mask: `url(/logos/${logo.file}.svg) center / contain no-repeat`,
            WebkitMask: `url(/logos/${logo.file}.svg) center / contain no-repeat`,
          }}
        />
      </span>
    );

  // Gold: the same gold bar as everywhere else on the platform.
  if (id === "GOLD" || id === "XAU_USD") return <GoldBar className={size} />;

  const photo = PHOTOS[id];
  if (photo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny local photo
      <img
        src={`/commodities/${photo}.jpg`}
        alt=""
        aria-hidden
        className={cn("rounded-full object-cover", size)}
      />
    );

  const badge = BADGES[id];
  if (badge)
    return (
      <span
        aria-hidden
        className={cn("@container grid place-items-center rounded-full font-bold text-white", size)}
        style={{ background: badge.bg }}
      >
        <span className="text-[38cqw] leading-none">{badge.text}</span>
      </span>
    );

  return <CoinBadge symbol={id.endsWith("USDT") ? id : `${id}USDT`} className={size} />;
}
