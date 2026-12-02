"use client";
/**
 * The Trade page workspace (desktop, lg+). Owns the shared state (symbol,
 * timeframe, side, order type, ticket fields, panel layout) so the chart,
 * order panel and positions panel always agree, and runs the paper engine.
 *
 * TradingView / EdgeFlo style: one white screen, no page scroll, panels sit
 * edge to edge separated by 1px lines. Both side panels fold away so the
 * chart can take the whole screen:
 *
 *   ┌ top bar: Trading · Balance · Open P&L · Equity · Daily loss · [Trade] ┐
 *   ├ routine banner ────────────────────────────────────────────────────────┤
 *   │ chart  (entry / SL / TP lines)             │ order panel (folds away)  │
 *   ├═ open / pending / closed ══════════════════┤                           │
 *   └────────────────────────────────────────────┴───────────────────────────┘
 *
 * Phones and tablets get <DesktopOnlyNotice /> instead (see trade-screen.tsx).
 */
import { useEffect, useRef, useState } from "react";
import { priceDecimals } from "@/lib/format";
import { getLiveTick, onLiveTicks, useLiveTick } from "@/features/market/live-store";
import { TICKER_SYMBOLS, type TradeInterval } from "@/features/market/symbols";
import { useBookTicker } from "@/features/market/use-book-ticker";
import { computeTicket, defaultLevels, type OrderType, type Side } from "../order-math";
import {
  freeMargin,
  lockReason,
  onPrice,
  placeOrder,
  todayStats,
  updatePosition,
  usePaperAccount,
  watchedSymbols,
} from "../paper-engine";
import { useLocalPref } from "../use-local-pref";
import { brokerQuote, DEFAULT_LEVERAGE } from "../paper-account";
import { useOpenPnl } from "../use-open-pnl";
import { AccountBar } from "./account-bar";
import { ConfirmHost, confirmAction } from "./confirm-dialog";
import { EngineToasts } from "./engine-toasts";
import { OrderPanel, type TicketFields } from "./order-panel";
import { PositionsPanel, POSITIONS_STRIP_HEIGHT, type PositionsTab } from "./positions-panel";
import { RoutineBanner } from "./routine-banner";
import { TradeChart, type ChartLine, type PlaceKind } from "./trade-chart";

const toField = (n: number) => n.toFixed(priceDecimals(n));
const parse = (s: string) =>
  s.trim() === "" || !Number.isFinite(Number(s)) ? undefined : Number(s);

export function TradeWorkspace() {
  const [symbol, setSymbol] = useState<string>(TICKER_SYMBOLS[0].symbol);
  const [interval, setInterval] = useState<TradeInterval>("5m");
  const [side, setSide] = useState<Side>("buy");
  const [orderType, setOrderType] = useState<OrderType>("market");
  const [fields, setFields] = useState<TicketFields>({
    entryPrice: "",
    stopLoss: "",
    takeProfit: "",
    riskPercent: "0.5",
  });
  const [positionsTab, setPositionsTab] = useState<PositionsTab>("open");
  const [placeMode, setPlaceMode] = useState<PlaceKind | null>(null);

  // Esc cancels the "Place on chart" tool.
  useEffect(() => {
    if (!placeMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlaceMode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placeMode]);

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

  const account = usePaperAccount();
  const openPnl = useOpenPnl();
  // Leverage for crypto: TradingView's paper default (10:1), remembered per trader.
  const [leverage, setLeverage] = useLocalPref<number>(
    "jaguar-leverage-crypto",
    DEFAULT_LEVERAGE.crypto,
  );
  const locked = lockReason(account);
  // Live bid/ask. Right after switching markets the first bookTicker message can
  // take a few seconds, so fall back to the last traded price (already streaming
  // for every market) to keep the ticket usable instantly.
  const book = useBookTicker(symbol);
  const lastTrade = useLiveTick(symbol);
  // Exchange mid price -> broker-style quote with a Standard-account spread.
  const mid = book ? (book.bid + book.ask) / 2 : lastTrade?.price;
  const quote = mid !== undefined ? brokerQuote(mid) : undefined;
  const market = TICKER_SYMBOLS.find((s) => s.symbol === symbol)!;
  const marketPrice = quote ? (side === "buy" ? quote.ask : quote.bid) : undefined;

  // ---- Run the paper engine: every live tick checks fills, stops and targets ----
  useEffect(
    () =>
      onLiveTicks(() => {
        for (const s of watchedSymbols()) {
          const tick = getLiveTick(s);
          if (tick) onPrice(s, tick.price);
        }
      }),
    [],
  );

  // ---- Fresh default levels whenever the market, side or order type changes ----
  // ("Adjusting state while rendering": React's recommended alternative to an effect.)
  // SL 1% away, TP 2% away (1:2), anchored to the price at that moment so the
  // lines stay put instead of following every tick.
  // (Not on order-type changes: placing an entry on the chart switches the type,
  // and that must not wipe the levels the trader just placed.)
  const seedKey = `${symbol}|${side}`;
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
    balance: account.balance,
    marketPrice,
    leverage,
    freeMargin: freeMargin(account, openPnl),
  });

  // ---- Lines on the chart ----
  // Open positions on this market: solid; their SL / TP drag to move the real position.
  // The order ticket (while the panel is open): dashed; dragging edits the form.
  const livePrice = () => getLiveTick(symbol)?.price ?? marketPrice ?? 0;
  const short = (n: number) => String(Number(n.toPrecision(4)));
  const chartLines: ChartLine[] = [];
  for (const p of account.positions) {
    if (p.symbol !== symbol) continue;
    chartLines.push({
      id: `${p.id}-entry`,
      price: p.entry,
      kind: "entry",
      style: "position",
      title: `${p.side === "buy" ? "Long" : "Short"} ${short(p.size)}`,
    });
    chartLines.push({
      id: `${p.id}-sl`,
      price: p.stopLoss,
      kind: "sl",
      style: "position",
      title: "SL",
      onMove: (price) => updatePosition(p.id, { stopLoss: price }, livePrice()),
    });
    if (p.takeProfit !== undefined) {
      chartLines.push({
        id: `${p.id}-tp`,
        price: p.takeProfit,
        kind: "tp",
        style: "position",
        title: "TP",
        onMove: (price) => updatePosition(p.id, { takeProfit: price }, livePrice()),
      });
    }
  }
  if (orderPanelOpen) {
    const set = (key: keyof TicketFields) => (price: number) =>
      setFields((f) => ({ ...f, [key]: toField(price) }));
    if (orderType !== "market" && entry !== undefined) {
      chartLines.push({
        id: "ticket-entry",
        price: entry,
        kind: "entry",
        style: "ticket",
        title: "Order",
        onMove: set("entryPrice"),
      });
    }
    const sl = parse(fields.stopLoss);
    const tp = parse(fields.takeProfit);
    if (sl !== undefined) {
      chartLines.push({
        id: "ticket-sl",
        price: sl,
        kind: "sl",
        style: "ticket",
        title: "New SL",
        onMove: set("stopLoss"),
      });
    }
    if (tp !== undefined) {
      chartLines.push({
        id: "ticket-tp",
        price: tp,
        kind: "tp",
        style: "ticket",
        title: "New TP",
        onMove: set("takeProfit"),
      });
    }
  }

  /**
   * A level clicked onto the chart. An entry away from the market becomes a
   * pending order: below the market a buy is a LIMIT (buy the dip), above it a
   * STOP (buy the breakout); mirrored for sells.
   */
  function placeOnChart(kind: PlaceKind, price: number) {
    setOrderPanelOpen(true);
    if (kind === "sl") return setFields((f) => ({ ...f, stopLoss: toField(price) }));
    if (kind === "tp") return setFields((f) => ({ ...f, takeProfit: toField(price) }));
    setFields((f) => ({ ...f, entryPrice: toField(price) }));
    if (marketPrice !== undefined) {
      const below = price < marketPrice;
      setOrderType((side === "buy") === below ? "limit" : "stop");
    }
  }

  // Confirm new orders (beginners), unless the trader ticked "Don't ask me again".
  const [skipOrderConfirm, setSkipOrderConfirm] = useLocalPref<boolean>(
    "jaguar-trade-skip-order-confirm",
    false,
  );

  async function place() {
    if (!ticket.ok || entry === undefined) return;
    if (!skipOrderConfirm) {
      const asset = market.displayName.split("/")[0];
      const ok = await confirmAction({
        title: `${side === "buy" ? "Buy" : "Sell"} ${ticket.size.toFixed(ticket.sizeDecimals)} ${asset}?`,
        body: (
          <>
            {orderType === "market"
              ? `Market order, fills now at about ${entry.toLocaleString("en-US")}.`
              : `${orderType === "limit" ? "Limit" : "Stop"} order, waits for ${entry.toLocaleString("en-US")}.`}{" "}
            Stop loss <b>{fields.stopLoss}</b>
            {fields.takeProfit ? (
              <>
                , take profit <b>{fields.takeProfit}</b>
              </>
            ) : null}
            . You risk <b>${ticket.lossAtStop.toFixed(2)}</b>
            {ticket.rewardAtTarget !== undefined && (
              <>
                {" "}
                to make <b>${ticket.rewardAtTarget.toFixed(2)}</b>
              </>
            )}
            .
          </>
        ),
        confirmLabel: `Place ${side} order`,
        tone: side === "buy" ? "profit" : "loss",
        dontAskAgain: (checked) => checked && setSkipOrderConfirm(true),
      });
      if (!ok) return;
    }
    const error = placeOrder({
      symbol,
      displayName: market.displayName,
      side,
      type: orderType,
      price: entry,
      size: ticket.size,
      stopLoss: parse(fields.stopLoss)!,
      takeProfit: parse(fields.takeProfit),
      leverage,
    });
    if (error) {
      window.alert(error);
      return;
    }
    // Show the new trade, and start the next ticket from fresh levels.
    setPositionsTab(orderType === "market" ? "open" : "pending");
    setPositionsOpen(true);
    setSeededKey(null);
  }

  return (
    <div className="bg-background flex h-dvh flex-col">
      <AccountBar orderPanelOpen={orderPanelOpen} onOrderPanelChange={setOrderPanelOpen} />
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
              lines={chartLines}
              placeMode={placeMode}
              onPlaceModeChange={setPlaceMode}
              onPlace={placeOnChart}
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
              tab={positionsTab}
              onTabChange={setPositionsTab}
              onResize={setPositionsHeight}
              getMaxHeight={() => (columnRef.current?.clientHeight ?? 600) * 0.7}
            />
          </section>
        </div>

        {/* ---- Order panel (folded away completely; the top bar's Trade button brings it back) ---- */}
        {orderPanelOpen && (
          <aside aria-label="Order panel" className="border-border w-[330px] shrink-0 border-l">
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
              tradesToday={todayStats(account).tradesToday}
              locked={locked}
              onPlace={place}
              balance={account.balance}
              leverage={leverage}
              onLeverageChange={setLeverage}
            />
          </aside>
        )}
      </div>

      <EngineToasts orderPanelOpen={orderPanelOpen} />
      <ConfirmHost />
    </div>
  );
}
