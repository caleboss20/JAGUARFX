"use client";
/**
 * The DOM tab of the order panel: the live order book for day traders, like
 * TradingView's "Order | DOM". A ladder of prices, sellers waiting above the
 * price and buyers below, each with how much is waiting there and a bar to
 * compare; unusually big orders ("walls") are bold.
 *
 * Click the Buy or Sell side of a level to get that order ready in the form
 * (a limit or a stop, order-book.ts `orderForLevel`); it is never sent from
 * here. The feed (depth-store.ts) only runs while this tab is on screen.
 * Crypto only: forex has no order book on our free feeds, and we say so
 * rather than invent one. Colours stay neutral (green and red are for profit
 * and loss); the side tells buyers from sellers.
 */
import { InfoTip } from "@/components/ui/info-tip";
import { useOrderBook } from "@/features/market/depth-store";
import {
  buyShare,
  formatSize,
  ladderRows,
  orderForLevel,
  type LadderRow,
} from "@/features/market/order-book";
import { marketInfo } from "@/features/market/symbols";
import type { BookTicker } from "@/features/market/use-book-ticker";
import { formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";

export function OrderBookPanel({
  symbol,
  quote,
  onPick,
}: {
  symbol: string;
  quote: BookTicker | undefined;
  onPick: (side: "buy" | "sell", price: number) => void;
}) {
  const market = marketInfo(symbol);
  const hasBook = market?.kind === "crypto";
  const book = useOrderBook(hasBook ? symbol : null);

  if (!hasBook)
    return (
      <Note>
        No order book for {market?.displayName ?? "this market"}: our free forex prices don&apos;t
        include one, and Jaguar never makes one up. Open a crypto market to see it.
      </Note>
    );
  if (!book) return <Note>Connecting to the order book...</Note>;

  const rows = ladderRows(book);
  const buyers = Math.round(buyShare(book) * 100);
  const spread = book.asks[0].price - book.bids[0].price;
  const firstBid = rows.findIndex((r) => r.side === "bid");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="text-muted flex items-center justify-between px-3 pt-2.5 pb-1.5 text-[10.5px]">
        <span className="flex items-center gap-1">
          {market.displayName} order book, live
          <InfoTip title="The order book">
            <p>
              Orders waiting to buy (below the price) and to sell (above it), and how much at each
              price. A big amount can act like a wall the price struggles to pass.
            </p>
            <p className="mt-1.5">
              Click the Buy or Sell side of a price to get that order ready. You still check and
              place it.
            </p>
          </InfoTip>
        </span>
        <span className="tabular">{buyers}% buyers</span>
      </div>

      <div className="text-muted border-border grid grid-cols-[1fr_auto_1fr] border-y px-3 py-1 text-[10px] font-medium">
        <span>Buy</span>
        <span className="text-center">Price</span>
        <span className="text-right">Sell</span>
      </div>

      <div
        role="grid"
        aria-label="Order book"
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto"
      >
        {rows.map((r, i) => (
          <div key={`${r.side}${r.price}`}>
            {i === firstBid && (
              <div className="text-muted bg-foreground/[0.03] tabular py-1 text-center text-[10px]">
                Spread {formatQuote(spread, priceDecimals(book.bids[0].price))}
              </div>
            )}
            <LadderLine row={r} quote={quote} onPick={onPick} />
          </div>
        ))}
      </div>

      <p className="text-muted border-border border-t px-3 py-2 text-[10px] leading-snug">
        Practice: your own orders don&apos;t join this real queue; they fill at the live price.
      </p>
    </div>
  );
}

function LadderLine({
  row,
  quote,
  onPick,
}: {
  row: LadderRow;
  quote: BookTicker | undefined;
  onPick: (side: "buy" | "sell", price: number) => void;
}) {
  const price = formatQuote(row.price);
  const pick = (side: "buy" | "sell") => {
    const kind = quote ? orderForLevel(side, row.price, quote) : "limit";
    return {
      onClick: () => onPick(side, row.price),
      disabled: !quote,
      title: `Get a ${kind} ${side} ready at ${price}`,
      "aria-label": `${side === "buy" ? "Buy" : "Sell"} ${kind} at ${price}`,
    };
  };
  const size = (
    <span className={cn("tabular relative", row.big && "text-foreground font-semibold")}>
      {formatSize(row.size)}
    </span>
  );
  return (
    <div role="row" className="group grid h-6 grid-cols-[1fr_auto_1fr] text-[11px]">
      <button
        type="button"
        {...pick("buy")}
        className="hover:bg-foreground/[0.06] relative flex items-center px-3 text-left disabled:cursor-default"
      >
        {row.side === "bid" && (
          <>
            <Bar share={row.share} from="left" />
            {size}
          </>
        )}
      </button>
      <span
        className={cn(
          "tabular grid min-w-20 place-items-center px-1",
          row.big ? "text-foreground font-semibold" : "text-foreground/80",
        )}
      >
        {price}
      </span>
      <button
        type="button"
        {...pick("sell")}
        className="hover:bg-foreground/[0.06] relative flex items-center justify-end px-3 text-right disabled:cursor-default"
      >
        {row.side === "ask" && (
          <>
            <Bar share={row.share} from="right" />
            {size}
          </>
        )}
      </button>
    </div>
  );
}

/** How much waits at a level against the largest on screen. */
function Bar({ share, from }: { share: number; from: "left" | "right" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-foreground/[0.08] absolute inset-y-0.5",
        from === "left" ? "left-0" : "right-0",
      )}
      style={{ width: `${Math.max(2, share * 100)}%` }}
    />
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted px-4 py-8 text-center text-[11.5px] leading-relaxed">{children}</p>
  );
}
