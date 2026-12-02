"use client";
/**
 * The Trade page workspace (desktop, lg+). Owns the shared state (symbol,
 * timeframe, side, order type) so the chart and order panel always agree.
 *
 * TradingView-style: one white screen, no page scroll, panels sit edge to
 * edge and are separated by 1px border lines (no grey gaps, no floating cards).
 *
 *   ┌ account bar ──────────────────────────────────────────┐
 *   ├ routine banner ────────────────────────────────────────┤
 *   │ chart                                  │ order panel   │
 *   │                                        │               │
 *   ├ open / pending / closed ───────────────┤               │
 *   └────────────────────────────────────────┴───────────────┘
 *
 * Phones and tablets get <DesktopOnlyNotice /> instead (see trade/page.tsx).
 */
import { useState } from "react";
import { TICKER_SYMBOLS, type ChartInterval } from "@/features/market/symbols";
import { useBookTicker } from "@/features/market/use-book-ticker";
import { AccountBar } from "./account-bar";
import { OrderPanel, type OrderType, type Side } from "./order-panel";
import { PositionsPanel } from "./positions-panel";
import { RoutineBanner } from "./routine-banner";
import { TradeChart } from "./trade-chart";

export function TradeWorkspace() {
  const [symbol, setSymbol] = useState<string>(TICKER_SYMBOLS[0].symbol);
  const [interval, setInterval] = useState<ChartInterval>("5m");
  const [side, setSide] = useState<Side>("buy");
  const [orderType, setOrderType] = useState<OrderType>("market");
  const quote = useBookTicker(symbol);
  const market = TICKER_SYMBOLS.find((s) => s.symbol === symbol)!;

  return (
    <div className="bg-background flex h-dvh flex-col">
      <AccountBar />
      <RoutineBanner />

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <section aria-label="Chart" className="min-h-0 flex-1">
            <TradeChart
              symbol={symbol}
              displayName={market.displayName}
              interval={interval}
              onIntervalChange={setInterval}
            />
          </section>
          <section aria-label="Positions" className="border-border h-52 shrink-0 border-t">
            <PositionsPanel />
          </section>
        </div>

        <aside
          aria-label="Order panel"
          className="border-border w-[340px] shrink-0 overflow-y-auto border-l"
        >
          <OrderPanel
            symbol={symbol}
            onSymbolChange={setSymbol}
            side={side}
            onSideChange={setSide}
            orderType={orderType}
            onOrderTypeChange={setOrderType}
            quote={quote}
          />
        </aside>
      </div>
    </div>
  );
}
