"use client";
/**
 * Step 1 visual: a mini paper account with the LIVE Bitcoin price.
 *
 * Reads from the shared live price store (one WebSocket for the whole page,
 * seeded by the server so it shows a real price immediately).
 */
import { useLiveTick } from "@/features/market/live-store";
import { formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PaperAccountPreview() {
  const btc = useLiveTick("BTCUSDT");

  return (
    <div className="border-border bg-background rounded-xl border p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-muted">Paper account</span>
        <span className="border-brand/40 text-brand-ink rounded-sm border px-1.5 text-[10px] font-semibold tracking-wider">
          PAPER
        </span>
      </div>
      <div className="tabular mt-1 text-2xl font-semibold">$10,000.00</div>

      <div className="bg-foreground/[0.04] mt-4 flex items-center justify-between rounded-lg px-3 py-2.5">
        <span className="font-medium">BTC/USD</span>
        <span className="tabular flex items-center gap-2">
          {btc ? (
            <>
              <span
                key={btc.price} // restart the flash on every new price
                className={cn(
                  "rounded-sm px-1",
                  btc.direction === "up" && "animate-flash-up",
                  btc.direction === "down" && "animate-flash-down",
                )}
              >
                {formatPrice(btc.price)}
              </span>
              <span
                className={cn("text-xs", btc.changePercent24h >= 0 ? "text-profit" : "text-loss")}
              >
                {formatPercent(btc.changePercent24h)}
              </span>
            </>
          ) : (
            <span className="text-muted">Connecting…</span>
          )}
        </span>
      </div>

      <div className="text-muted mt-3 flex justify-between text-xs">
        <span>Real money at risk</span>
        <span className="text-foreground tabular">$0.00</span>
      </div>
    </div>
  );
}
