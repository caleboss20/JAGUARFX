"use client";
/**
 * A slow, endless strip of live crypto prices (used at the top of the footer).
 *
 * Reads from the shared live store, so it adds no extra WebSocket. The list is
 * rendered twice side by side and the track slides left by exactly one copy
 * (`animate-marquee`), which makes the loop seamless. Hovering pauses it.
 * Reduced motion: the strip stays still and can be scrolled sideways instead.
 */
import { TICKER_SYMBOLS } from "../symbols";
import { useLiveTick } from "../live-store";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export function FooterTicker() {
  return (
    <div className="no-scrollbar group overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <div className="animate-marquee flex w-max group-hover:[animation-play-state:paused]">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0">
            {TICKER_SYMBOLS.map((s) => (
              <TickerItem key={s.symbol} symbol={s.symbol} label={s.displayName} />
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

function TickerItem({ symbol, label }: { symbol: string; label: string }) {
  const tick = useLiveTick(symbol);
  const change = tick?.changePercent24h ?? 0;
  return (
    <li className="flex items-baseline gap-2 px-6 py-4 text-sm whitespace-nowrap">
      <span className="font-semibold">{label}</span>
      <span className="tabular text-muted">{tick ? formatPrice(tick.price) : "—"}</span>
      {tick && (
        <span className={cn("tabular text-xs", change >= 0 ? "text-profit" : "text-loss")}>
          {formatPercent(change)}
        </span>
      )}
    </li>
  );
}
