"use client";
/**
 * Bottom panel under the chart: Open positions · Pending orders · Closed positions.
 *
 * Works like EdgeFlo / TradingView's bottom panel:
 *   - Folded by default to its tab strip, so the chart gets the room.
 *   - Click a tab (or the chevron) to open it; the chevron folds it away again.
 *   - Drag the handle on its top edge to resize. Open state and height are
 *     remembered (the workspace owns them).
 *
 * Data comes from the paper engine; prices and P&L update live per row.
 */
import { PatienceNote } from "./patience-note";
import { TradePlanDetails } from "./trade-plan-details";
import { formatDuration } from "@/features/journal/trade-story";
import { useNow } from "@/features/plan/use-now";
import { ChevronUp, Inbox, Info, Maximize2, Minimize2, X } from "lucide-react";
import { useRef, useState } from "react";
import { ModifyDialog } from "./modify-dialog";
import { ClosedTradeExplainer } from "./closed-trade-explainer";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CoinBadge } from "@/features/market/components/coin-badge";
import { getLiveTick, useLiveTick } from "@/features/market/live-store";
import { exitPrice } from "../paper-account";
import { marketInfo, valueUsd } from "@/features/market/symbols";
import { confirmAction } from "./confirm-dialog";
import {
  cancelOrder,
  closeAll,
  closePartial,
  closePosition,
  markPnl,
  updatePosition,
  usePaperAccount,
  type ClosedTrade,
  type PendingOrder,
  type Position,
  sideFee,
} from "../paper-engine";

export type PositionsTab = "open" | "pending" | "closed";

/** A trade picked in the table, to show on the chart. */
export type TradeSelection = { kind: PositionsTab; id: string; symbol: string };

/** Height of the tab strip: what stays visible when the panel is folded. */
export const POSITIONS_STRIP_HEIGHT = 36;

export function PositionsPanel({
  open,
  onOpenChange,
  maximized = false,
  onMaximizedChange,
  tab,
  onTabChange,
  onResize,
  getMaxHeight,
  selectedId,
  onSelect,
  onHide,
}: {
  /** Close the whole panel (the chart's Trades button brings it back). */
  onHide?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Panel fills the chart area (the chart is hidden). */
  maximized?: boolean;
  onMaximizedChange?: (maximized: boolean) => void;
  tab: PositionsTab;
  onTabChange: (tab: PositionsTab) => void;
  /** Called while dragging the top edge, with the new height in px. */
  onResize: (height: number) => void;
  /** Tallest the panel may get (measured when a drag starts). */
  getMaxHeight: () => number;
  /** The trade currently shown on the chart (its row is highlighted). */
  selectedId?: string | null;
  /** Click a row: show that trade on the chart (click again to clear). */
  onSelect?: (selection: TradeSelection | null) => void;
}) {
  const account = usePaperAccount();
  const panelRef = useRef<HTMLDivElement>(null);
  const tabs: { id: PositionsTab; label: string; count: number }[] = [
    { id: "open", label: "Open positions", count: account.positions.length },
    { id: "pending", label: "Pending orders", count: account.pending.length },
    { id: "closed", label: "Closed positions", count: account.closed.length },
  ];

  // ---- Drag the top edge to resize ----
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    const startY = e.clientY;
    const startHeight = panelRef.current?.getBoundingClientRect().height ?? 0;
    if (!open) onOpenChange(true);
    const maxHeight = getMaxHeight();
    const onMove = (ev: PointerEvent) =>
      onResize(Math.min(maxHeight, Math.max(140, startHeight + (startY - ev.clientY))));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div ref={panelRef} className="relative flex h-full min-h-0 flex-col">
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize positions panel"
        onPointerDown={startResize}
        className="group absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize justify-center"
      >
        <span className="bg-border group-hover:bg-brand mt-1 h-1 w-10 rounded-full transition-colors" />
      </div>

      {/* ---- Tab strip ---- */}
      <div
        className="border-border flex shrink-0 items-center gap-2 px-2"
        style={{ height: POSITIONS_STRIP_HEIGHT, borderBottomWidth: open ? 1 : 0 }}
      >
        <div
          role="tablist"
          aria-label="Positions"
          className="no-scrollbar flex flex-1 overflow-x-auto"
        >
          {tabs.map((t) => {
            const selected = open && t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  onTabChange(t.id);
                  if (!open) onOpenChange(true);
                }}
                className={cn(
                  "relative h-9 shrink-0 px-3 text-[11.5px] whitespace-nowrap transition-colors",
                  selected ? "text-foreground font-medium" : "text-muted hover:text-foreground",
                )}
              >
                {t.label}
                <span
                  className={cn(
                    "tabular ml-1.5 rounded px-1.5 py-0.5 text-[10.5px]",
                    t.count > 0 && t.id !== "closed"
                      ? "bg-brand/15 text-brand-ink font-semibold"
                      : "bg-surface-raised text-muted",
                  )}
                >
                  {t.count}
                </span>
                {selected && (
                  <span className="bg-brand absolute inset-x-3 bottom-0 h-0.5 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={account.positions.length === 0}
          onClick={() => {
            const total = account.positions.reduce((sum, p) => {
              const t = getLiveTick(p.symbol);
              return t ? sum + netIfClosed(p, t.price) : sum;
            }, 0);
            void confirmAction({
              title: `Close all ${account.positions.length} positions?`,
              body: (
                <>
                  Every open trade closes now at the market price. Together that locks in about{" "}
                  <b className={total >= 0 ? "text-profit" : "text-loss"}>
                    {total >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(total))}
                  </b>{" "}
                  after fees. This can&apos;t be undone.
                </>
              ),
              confirmLabel: "Close all",
              cancelLabel: "Keep them open",
              tone: "loss",
            }).then((ok) => ok && closeAll((s) => getLiveTick(s)?.price));
          }}
          className="border-border text-foreground hover:bg-foreground/5 h-6 shrink-0 rounded-md border px-2.5 text-[10.5px] font-medium disabled:opacity-40"
        >
          Exit all
        </button>
        {onMaximizedChange && (
          <button
            type="button"
            onClick={() => onMaximizedChange(!maximized)}
            aria-label={maximized ? "Restore the chart" : "Maximise positions panel"}
            title={maximized ? "Restore the chart" : "Maximise: fill the chart area"}
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 shrink-0 place-items-center rounded-md"
          >
            {maximized ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-label={open ? "Collapse positions panel" : "Expand positions panel"}
          aria-expanded={open}
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 shrink-0 place-items-center rounded-md"
        >
          <ChevronUp
            className={cn("size-4 transition-transform duration-200", open && "rotate-180")}
          />
        </button>
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            aria-label="Close trades panel"
            title="Close: more room for the chart. The Trades button on the chart brings it back."
            className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-7 shrink-0 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* ---- Tables ---- */}
      {open && (
        <div role="tabpanel" className="no-scrollbar @container min-h-0 flex-1 overflow-auto">
          {tab === "open" &&
            (account.positions.length ? (
              <Table
                head={[
                  "Market",
                  "Side",
                  "Size",
                  "Entry",
                  "Price",
                  "Stop loss",
                  "Take profit",
                  "Open for",
                  "Swap",
                  "P&L",
                  "",
                ]}
              >
                {account.positions.map((p) => (
                  <PositionRow
                    key={p.id}
                    p={p}
                    selected={selectedId === p.id}
                    onSelect={() =>
                      onSelect?.(
                        selectedId === p.id ? null : { kind: "open", id: p.id, symbol: p.symbol },
                      )
                    }
                  />
                ))}
              </Table>
            ) : (
              <Empty text="No open positions. Place an order and it shows here." />
            ))}
          {tab === "pending" &&
            (account.pending.length ? (
              <Table
                head={[
                  "Market",
                  "Side",
                  "Type",
                  "Size",
                  "Trigger",
                  "Stop loss",
                  "Take profit",
                  "Placed",
                  "",
                ]}
              >
                {account.pending.map((o) => (
                  <PendingRow
                    key={o.id}
                    o={o}
                    selected={selectedId === o.id}
                    onSelect={() =>
                      onSelect?.(
                        selectedId === o.id
                          ? null
                          : { kind: "pending", id: o.id, symbol: o.symbol },
                      )
                    }
                  />
                ))}
              </Table>
            ) : (
              <Empty text="No pending orders. Limit and stop orders wait here until price gets there." />
            ))}
          {tab === "closed" &&
            (account.closed.length ? (
              <Table
                head={[
                  "Market",
                  "Side",
                  "Size",
                  "Entry",
                  "Exit",
                  "Result",
                  "Took",
                  "Swap",
                  "Net P&L",
                  "Closed",
                ]}
              >
                {account.closed.map((t) => (
                  <ClosedRow
                    key={t.id}
                    t={t}
                    selected={selectedId === t.id}
                    onSelect={() =>
                      onSelect?.(
                        selectedId === t.id ? null : { kind: "closed", id: t.id, symbol: t.symbol },
                      )
                    }
                  />
                ))}
              </Table>
            ) : (
              <Empty text="No closed trades yet." />
            ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <table className="w-full text-[12px]">
      <thead className="bg-surface text-muted sticky top-0 z-[1] text-[10.5px]">
        <tr className="border-border border-b">
          {head.map((h, i) => (
            <th
              key={i}
              className={cn(
                "h-9 px-3 font-medium whitespace-nowrap",
                i === 0 ? "text-left" : "text-right",
              )}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular">{children}</tbody>
    </table>
  );
}

const row = "border-border hover:bg-foreground/[0.02] border-b last:border-0";
const cell = "h-11 px-3 text-right whitespace-nowrap";

function MarketCell({ symbol }: { symbol: string }) {
  return (
    <td className="h-11 px-3">
      <span className="flex items-center gap-2 font-medium">
        <CoinBadge symbol={symbol} className="size-[18px] text-[7px]" />
        {marketInfo(symbol)?.displayName ?? symbol}
      </span>
    </td>
  );
}

function SideCell({ side }: { side: "buy" | "sell" }) {
  return (
    <td className={cell}>
      <span
        className={cn(
          "rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase",
          side === "buy" ? "bg-profit/15 text-profit" : "bg-loss/15 text-loss",
        )}
      >
        {side}
      </span>
    </td>
  );
}

/** What closing now would add to the balance: P&L minus entry + exit fees. */
/**
 * Inside the Close confirmation: how much to close (25%, 50%, 75% or all) and
 * what that locks in. The rest keeps its stop and target.
 */
function CloseShare({
  p,
  price,
  choice,
}: {
  p: Position;
  price: number;
  choice: { share: number };
}) {
  const [share, setShare] = useState(1);
  const net = netIfClosed({ ...p, size: p.size * share }, price);
  return (
    <>
      <PatienceNote p={p} price={price} />
      <span className="bg-foreground/[0.06] mb-3 flex w-fit rounded-md p-0.5 text-[12px] font-medium">
        {[0.25, 0.5, 0.75, 1].map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={share === x}
            onClick={() => {
              setShare(x);
              choice.share = x;
            }}
            className={cn(
              "rounded px-3 py-1",
              share === x ? "bg-surface text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {x === 1 ? "All" : `${x * 100}%`}
          </button>
        ))}
      </span>
      {share === 1 ? "It closes now" : `${share * 100}% closes now`} at about{" "}
      <b>{formatQuote(exitPrice(p.side, price, p.symbol))}</b>, locking in{" "}
      <b className={net >= 0 ? "text-profit" : "text-loss"}>
        {net >= 0 ? "+" : "−"}
        {formatMoney(Math.abs(net))}
      </b>{" "}
      after fees.{" "}
      {share === 1
        ? "Your stop loss and take profit are still active if you keep it."
        : "The rest keeps running with your stop loss and take profit."}
    </>
  );
}

function netIfClosed(p: Position, price: number) {
  return markPnl(p, price) - sideFee(p.symbol, p.size, p.entry) - sideFee(p.symbol, p.size, price);
}

const sizeText = (n: number) => String(Number(n.toPrecision(6)));
const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

function Pnl({ value }: { value: number }) {
  return (
    <span className={cn("font-semibold", value > 0 ? "text-profit" : value < 0 ? "text-loss" : "")}>
      {value > 0 ? "+" : ""}
      {formatMoney(value)}
    </span>
  );
}

function PositionRow({
  p,
  selected,
  onSelect,
}: {
  p: Position;
  selected: boolean;
  onSelect: () => void;
}) {
  const [modifying, setModifying] = useState(false);
  const tick = useLiveTick(p.symbol);
  const now = useNow();
  const pnl = tick ? markPnl(p, tick.price) : 0;
  // Where "Undo breakeven" puts the stop: the one saved when it moved, or (for
  // trades moved before that was saved) the stop the trade opened with.
  const undoStop =
    p.stopBeforeBreakeven ??
    (p.initialStopLoss !== undefined && p.initialStopLoss !== p.entry
      ? p.initialStopLoss
      : undefined);
  // NaN for a cross pair until its dollar rate arrives: shown as 0 rather than "NaN%".
  const pct = (pnl / valueUsd(p.symbol, p.size, p.entry)) * 100 || 0;
  return (
    <>
      <tr
        className={cn(row, "cursor-pointer", selected && "bg-brand/10 hover:bg-brand/10")}
        onClick={onSelect}
        title="Show this trade on the chart, and what you planned when you opened it"
        aria-selected={selected}
      >
        <MarketCell symbol={p.symbol} />
        <SideCell side={p.side} />
        <td className={cell}>{sizeText(p.size)}</td>
        <td className={cell}>{formatQuote(p.entry)}</td>
        {/* The price it would close at now (longs sell at the bid, shorts buy at the ask),
          so (price − entry) × size gives the P&L you see. */}
        <td
          className={cell}
          title="The price this would close at now (the Sell price for a buy, the Buy price for a sell)"
        >
          {tick ? formatQuote(exitPrice(p.side, tick.price, p.symbol)) : "—"}
        </td>
        <td className={cn(cell, p.stopLoss === p.entry ? "" : "text-loss")}>
          {formatQuote(p.stopLoss)}
          {p.stopLoss === p.entry && (
            <span className="text-muted block text-[10px] leading-tight">at entry (breakeven)</span>
          )}
        </td>
        <td className={cn(cell, "text-profit")}>
          {p.takeProfit ? formatQuote(p.takeProfit) : "—"}
        </td>
        {/* Counts up on its own, minute by minute. */}
        <td className={cn(cell, "text-muted")} title="How long this trade has been open">
          {now ? formatDuration(Math.max(0, now - p.openedAt)) : "—"}
        </td>
        <td
          className={cn(cell, (p.swap ?? 0) < 0 ? "text-loss" : "text-muted")}
          title="Overnight swap charged so far (in P&L)"
        >
          {p.swap ? `−$${Math.abs(p.swap).toFixed(2)}` : "—"}
        </td>
        <td className={cell}>
          <Pnl value={pnl} />
          <span className="text-muted ml-1.5 text-[10.5px]">
            {pct >= 0 ? "+" : ""}
            {pct.toFixed(2)}%
          </span>
        </td>
        <td className="h-11 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          {modifying && (
            <ModifyDialog
              target={{ kind: "position", item: p }}
              onClose={() => setModifying(false)}
            />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation(); // the row itself shows the trade on the chart
              setModifying(true);
            }}
            title="Modify stop loss and take profit"
            className="border-border hover:bg-foreground/5 mr-1.5 h-7 rounded-md border px-2.5 text-[10.5px] font-medium"
          >
            Modify
          </button>
          {/* Breakeven: move the stop to the entry once the trade is in profit
            (risk-free trade). Once moved, the same button puts the old stop back. */}
          {p.stopLoss === p.entry && undoStop !== undefined ? (
            <button
              type="button"
              disabled={!tick}
              onClick={(e) => {
                e.stopPropagation(); // the row itself shows the trade on the chart
                if (!tick || undoStop === undefined) return;
                updatePosition(
                  p.id,
                  { stopLoss: undoStop, stopBeforeBreakeven: undefined },
                  getLiveTick(p.symbol)?.price ?? tick.price,
                );
              }}
              title={`Put your stop back at ${formatQuote(undoStop)}`}
              className="border-border hover:bg-foreground/5 mr-1.5 h-7 rounded-md border px-2.5 text-[10.5px] font-medium disabled:opacity-40"
            >
              Undo breakeven
            </button>
          ) : (
            <button
              type="button"
              disabled={!tick || pnl <= 0 || p.stopLoss === p.entry}
              onClick={async (e) => {
                e.stopPropagation(); // the row itself shows the trade on the chart
                if (!tick) return;
                const ok = await confirmAction({
                  title: "Move stop loss to breakeven?",
                  body: (
                    <>
                      <p>
                        Your stop moves from <b>{formatQuote(p.stopLoss)}</b> to your entry at{" "}
                        <b>{formatQuote(p.entry)}</b>. If price comes back there, the trade closes
                        at about $0 instead of a loss.
                      </p>
                      <p className="mt-2">
                        &ldquo;About&rdquo; because price can jump a little past your stop between
                        two price updates, so it can close a few cents worse (this is called
                        slippage, and real brokers have it too). You can undo this any time.
                      </p>
                    </>
                  ),
                  confirmLabel: "Move to breakeven",
                  tone: "neutral",
                });
                if (ok)
                  updatePosition(
                    p.id,
                    { stopLoss: p.entry, stopBeforeBreakeven: p.stopLoss },
                    getLiveTick(p.symbol)?.price ?? tick.price,
                  );
              }}
              title={
                p.stopLoss === p.entry
                  ? "Your stop is already at your entry (breakeven). Use Modify to move it."
                  : pnl <= 0
                    ? "Breakeven works once the trade is in profit"
                    : "Move stop loss to entry, so this trade can't lose"
              }
              className="border-border hover:bg-foreground/5 mr-1.5 h-7 rounded-md border px-2.5 text-[10.5px] font-medium disabled:opacity-40"
            >
              {p.stopLoss === p.entry ? "At breakeven" : "Breakeven"}
            </button>
          )}
          <button
            type="button"
            disabled={!tick}
            onClick={async (e) => {
              e.stopPropagation(); // the row itself shows the trade on the chart
              if (!tick) return;
              const net = netIfClosed(p, tick.price);
              const choice = { share: 1 };
              const ok = await confirmAction({
                title: `Close your ${marketInfo(p.symbol)?.displayName ?? p.symbol} ${p.side === "buy" ? "long" : "short"}?`,
                body: <CloseShare p={p} price={tick.price} choice={choice} />,
                confirmLabel: "Close",
                cancelLabel: "Keep it open",
                tone: net >= 0 ? "profit" : "loss",
              });
              const latest = getLiveTick(p.symbol)?.price;
              if (ok && latest)
                if (choice.share >= 1) closePosition(p.id, latest);
                else closePartial(p.id, choice.share, latest);
            }}
            className="border-border hover:bg-foreground/5 h-7 rounded-md border px-2.5 text-[10.5px] font-medium disabled:opacity-40"
          >
            Close
          </button>
        </td>
      </tr>
      {selected && (
        <tr>
          <td colSpan={11} className="p-0">
            <TradePlanDetails p={p} livePnl={pnl} />
          </td>
        </tr>
      )}
    </>
  );
}

function PendingRow({
  o,
  selected,
  onSelect,
}: {
  o: PendingOrder;
  selected: boolean;
  onSelect: () => void;
}) {
  const [modifying, setModifying] = useState(false);
  return (
    <tr
      className={cn(row, "cursor-pointer", selected && "bg-brand/10 hover:bg-brand/10")}
      onClick={onSelect}
      title="Show this trade on the chart"
      aria-selected={selected}
    >
      <MarketCell symbol={o.symbol} />
      <SideCell side={o.side} />
      <td className={cn(cell, "capitalize")}>{o.type}</td>
      <td className={cell}>{sizeText(o.size)}</td>
      <td className={cell}>{formatQuote(o.price)}</td>
      <td className={cn(cell, "text-loss")}>{formatQuote(o.stopLoss)}</td>
      <td className={cn(cell, "text-profit")}>{o.takeProfit ? formatQuote(o.takeProfit) : "—"}</td>
      <td className={cn(cell, "text-muted")}>{time(o.createdAt)}</td>
      <td className="h-11 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        {modifying && (
          <ModifyDialog target={{ kind: "pending", item: o }} onClose={() => setModifying(false)} />
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation(); // the row itself shows the trade on the chart
            setModifying(true);
          }}
          title="Modify order price, stop loss and take profit"
          className="border-border hover:bg-foreground/5 mr-1.5 h-7 rounded-md border px-2.5 text-[10.5px] font-medium"
        >
          Modify
        </button>

        <button
          type="button"
          onClick={async (e) => {
            e.stopPropagation(); // the row itself shows the trade on the chart
            const ok = await confirmAction({
              title: "Cancel this pending order?",
              body: (
                <>
                  Your {o.type} {o.side} of {sizeText(o.size)} at <b>{formatQuote(o.price)}</b> will
                  be removed and won&apos;t fill.
                </>
              ),
              confirmLabel: "Cancel order",
              cancelLabel: "Keep it",
              tone: "loss",
            });
            if (ok) cancelOrder(o.id);
          }}
          aria-label="Cancel order"
          title="Cancel order"
          className="text-muted hover:text-loss hover:bg-loss/10 inline-grid size-7 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </td>
    </tr>
  );
}

const REASON = {
  "take-profit": "Take profit",
  "stop-loss": "Stop loss",
  manual: "Closed",
  "stop-out": "Stop out",
  "rule-break": "Rule broken",
} as const;

function ClosedRow({
  t,
  selected,
  onSelect,
}: {
  t: ClosedTrade;
  selected: boolean;
  onSelect: () => void;
}) {
  const [explain, setExplain] = useState(false);
  return (
    <tr
      className={cn(row, "cursor-pointer", selected && "bg-brand/10 hover:bg-brand/10")}
      onClick={onSelect}
      title="Show this trade on the chart"
      aria-selected={selected}
    >
      <MarketCell symbol={t.symbol} />
      <SideCell side={t.side} />
      <td className={cell}>{sizeText(t.size)}</td>
      <td className={cell}>{formatQuote(t.entry)}</td>
      <td className={cell}>{formatQuote(t.exit)}</td>
      <td className={cn(cell, "text-muted")}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation(); // the row itself shows the trade on the chart
            setExplain(true);
          }}
          title="What happened in this trade? Explained step by step"
          className="hover:text-foreground inline-flex items-center gap-1 underline decoration-dotted underline-offset-2"
        >
          {REASON[t.reason]}
          <Info className="size-3.5" aria-hidden />
        </button>
        {explain && <ClosedTradeExplainer trade={t} onClose={() => setExplain(false)} />}
      </td>
      <td className={cn(cell, "text-muted")} title="How long the trade took, from entry to exit">
        {formatDuration(t.closedAt - t.openedAt)}
      </td>
      <td className={cn(cell, (t.swap ?? 0) < 0 ? "text-loss" : "text-muted")}>
        {t.swap ? `−$${Math.abs(t.swap).toFixed(2)}` : "—"}
      </td>
      <td className={cell}>
        <Pnl value={t.pnl} />
      </td>
      <td className={cn(cell, "text-muted")}>{time(t.closedAt)}</td>
    </tr>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="text-muted grid h-full place-items-center p-6 text-center text-[12px]">
      <div className="flex flex-col items-center gap-2">
        <Inbox className="size-6 opacity-60" />
        {text}
      </div>
    </div>
  );
}
