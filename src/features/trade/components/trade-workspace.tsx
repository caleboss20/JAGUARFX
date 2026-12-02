"use client";
/**
 * The Trade page workspace (desktop, lg+). Owns the shared state (symbol,
 * timeframe, side, order type, ticket fields, panel layout) so the chart,
 * order panel and positions panel always agree.
 *
 * TradingView / EdgeFlo style: one white screen, no page scroll, panels sit
 * edge to edge separated by 1px lines. Both side panels fold away so the
 * chart can take the whole screen:
 *
 *   ┌ account bar ───────────────────────────────────────────┐
 *   ├ routine banner ────────────────────────────────────────┤
 *   │ chart  (entry / SL / TP lines)          │ order panel  │ [>>] folds to a rail
 *   │                                         │              │
 *   ├═ open / pending / closed ═══════════════┤              │ drag ═ to resize,
 *   └─────────────────────────────────────────┴──────────────┘ chevron to fold
 *
 * Phones and tablets get <DesktopOnlyNotice /> instead (see trade-screen.tsx).
 */
import { PanelRightOpen } from "lucide-react";
import { useRef, useState } from "react";
import { priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TICKER_SYMBOLS, type ChartInterval } from "@/features/market/symbols";
import { useBookTicker } from "@/features/market/use-book-ticker";
import { computeTicket, defaultLevels, type OrderType, type Side } from "../order-math";
import { PAPER_ACCOUNT } from "../paper-account";
import { useLocalPref } from "../use-local-pref";
import { AccountBar } from "./account-bar";
import { OrderPanel, type TicketFields } from "./order-panel";
import { PositionsPanel, POSITIONS_STRIP_HEIGHT } from "./positions-panel";
import { RoutineBanner } from "./routine-banner";
import { TradeChart } from "./trade-chart";

const toField = (n: number) => n.toFixed(priceDecimals(n));
const parse = (s: string) =>
  s.trim() === "" || !Number.isFinite(Number(s)) ? undefined : Number(s);

export function TradeWorkspace() {
  const [symbol, setSymbol] = useState<string>(TICKER_SYMBOLS[0].symbol);
  const [interval, setInterval] = useState<ChartInterval>("5m");
  const [side, setSide] = useState<Side>("buy");
  const [orderType, setOrderType] = useState<OrderType>("market");
  const [fields, setFields] = useState<TicketFields>({
    entryPrice: "",
    stopLoss: "",
    takeProfit: "",
    riskPercent: "0.5",
  });

  // Layout preferences, remembered between visits.
  const [orderPanelOpen, setOrderPanelOpen] = useLocalPref<boolean>(
    "jaguar-trade-order-panel",
    true,
  );
  const [positionsOpen, setPositionsOpen] = useLocalPref<boolean>(
    "jaguar-trade-positions-open",
    false,
  );
  const [positionsHeight, setPositionsHeight] = useLocalPref<number>(
    "jaguar-trade-positions-h",
    240,
  );
  const columnRef = useRef<HTMLDivElement>(null);

  const quote = useBookTicker(symbol);
  const market = TICKER_SYMBOLS.find((s) => s.symbol === symbol)!;
  const marketPrice = quote ? (side === "buy" ? quote.ask : quote.bid) : undefined;

  // ---- Fresh default levels whenever the market, side or order type changes ----
  // ("Adjusting state while rendering": React's recommended alternative to an effect.)
  // SL 1% away, TP 2% away (1:2), anchored to the price at that moment so the
  // lines stay put instead of following every tick.
  const seedKey = `${symbol}|${side}|${orderType}`;
  const [seededKey, setSeededKey] = useState<string | null>(null);
  if (marketPrice !== undefined && seededKey !== seedKey) {
    setSeededKey(seedKey);
    const { stopLoss, takeProfit } = defaultLevels(side, marketPrice);
    setFields((f) => ({
      ...f,
      entryPrice: toField(marketPrice),
      stopLoss: toField(stopLoss),
      takeProfit: toField(takeProfit),
    }));
  }

  const entry = orderType === "market" ? marketPrice : parse(fields.entryPrice);
  const ticket = computeTicket({
    side,
    type: orderType,
    entry,
    stopLoss: parse(fields.stopLoss),
    takeProfit: parse(fields.takeProfit),
    riskPercent: parse(fields.riskPercent),
    balance: PAPER_ACCOUNT.startingBalance,
    marketPrice,
  });

  return (
    <div className="bg-background flex h-dvh flex-col">
      <AccountBar />
      <RoutineBanner />

      <div className="flex min-h-0 flex-1">
        {/* ---- Chart + positions ---- */}
        <div ref={columnRef} className="flex min-w-0 flex-1 flex-col">
          <section aria-label="Chart" className="min-h-0 flex-1">
            <TradeChart
              symbol={symbol}
              displayName={market.displayName}
              interval={interval}
              onIntervalChange={setInterval}
              levels={{
                entry: orderType === "market" ? undefined : entry,
                stopLoss: parse(fields.stopLoss),
                takeProfit: parse(fields.takeProfit),
              }}
            />
          </section>
          <section
            aria-label="Positions"
            className="border-border shrink-0 border-t"
            style={{ height: positionsOpen ? positionsHeight : POSITIONS_STRIP_HEIGHT }}
          >
            <PositionsPanel
              open={positionsOpen}
              onOpenChange={setPositionsOpen}
              onResize={setPositionsHeight}
              getMaxHeight={() => (columnRef.current?.clientHeight ?? 600) * 0.7}
            />
          </section>
        </div>

        {/* ---- Order panel, or its slim rail when folded ---- */}
        <aside
          aria-label="Order panel"
          className={cn("border-border shrink-0 border-l", orderPanelOpen ? "w-[360px]" : "w-14")}
        >
          {orderPanelOpen ? (
            <OrderPanel
              symbol={symbol}
              onSymbolChange={setSymbol}
              side={side}
              onSideChange={setSide}
              orderType={orderType}
              onOrderTypeChange={setOrderType}
              quote={quote}
              fields={fields}
              onFieldsChange={(patch) => setFields((f) => ({ ...f, ...patch }))}
              entry={entry}
              ticket={ticket}
              onCollapse={() => setOrderPanelOpen(false)}
            />
          ) : (
            <div className="flex flex-col items-center gap-2 py-2">
              <button
                type="button"
                onClick={() => setOrderPanelOpen(true)}
                aria-label="Open order panel"
                title="Open order panel"
                className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-10 place-items-center rounded-md"
              >
                <PanelRightOpen className="size-4" />
              </button>
              {(["buy", "sell"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSide(s);
                    setOrderPanelOpen(true);
                  }}
                  aria-label={`New ${s} order`}
                  title={`New ${s} order`}
                  className={cn(
                    "grid size-10 place-items-center rounded-md text-xs font-bold text-white",
                    s === "buy" ? "bg-profit" : "bg-loss",
                  )}
                >
                  {s === "buy" ? "B" : "S"}
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
