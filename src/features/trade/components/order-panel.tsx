"use client";
/**
 * The order panel (right column of the Trade workspace).
 *
 *   Trading open · Within all guardrails          0 / 5 trades today
 *   [ Symbol ▾ ]
 *   [ Market | Limit | Stop ]
 *   [ BUY @ ask ][ SELL @ bid ]          <- live prices, picks the side
 *   ( stop loss · take profit · auto sizing: piece 2 )
 *   [ Place BUY order ]                  <- disabled until piece 2
 *
 * Piece 1 is the OUTLINE: everything here is real and live except placing
 * orders. The symbol, side and order type are controlled by the workspace so
 * the chart stays in sync with this panel.
 */
import { Check, ChevronDown } from "lucide-react";
import { formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TICKER_SYMBOLS } from "@/features/market/symbols";
import type { BookTicker } from "@/features/market/use-book-ticker";
import { DEFAULT_GUARDRAILS } from "../paper-account";

export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop";

const ORDER_TYPES: { value: OrderType; label: string }[] = [
  { value: "market", label: "Market" },
  { value: "limit", label: "Limit" },
  { value: "stop", label: "Stop" },
];

export function OrderPanel({
  symbol,
  onSymbolChange,
  side,
  onSideChange,
  orderType,
  onOrderTypeChange,
  quote,
}: {
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  side: Side;
  onSideChange: (side: Side) => void;
  orderType: OrderType;
  onOrderTypeChange: (type: OrderType) => void;
  quote: BookTicker | undefined;
}) {
  return (
    <div className="flex flex-col gap-4 p-4">
      {/* ---- Guardrail status ---- */}
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="bg-profit/15 text-profit rounded-full px-2 py-0.5 font-semibold">
            Trading open
          </span>
          <span className="text-muted flex items-center gap-1">
            <Check className="size-3.5" /> Within all guardrails
          </span>
        </div>
        <span className="text-muted tabular">
          <span className="text-foreground font-semibold">0</span> /{" "}
          {DEFAULT_GUARDRAILS.maxTradesPerDay} trades
        </span>
      </div>

      {/* ---- Symbol ---- */}
      <label className="relative block">
        <span className="sr-only">Market</span>
        <select
          value={symbol}
          onChange={(e) => onSymbolChange(e.target.value)}
          className="border-border bg-surface-raised h-11 w-full appearance-none rounded-md border pr-9 pl-3 font-semibold"
        >
          {TICKER_SYMBOLS.map((s) => (
            <option key={s.symbol} value={s.symbol}>
              {s.displayName} · {s.name}
            </option>
          ))}
        </select>
        <ChevronDown className="text-muted pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
      </label>

      {/* ---- Order type ---- */}
      <div
        role="tablist"
        aria-label="Order type"
        className="bg-surface-raised grid grid-cols-3 rounded-md p-1"
      >
        {ORDER_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={t.value === orderType}
            onClick={() => onOrderTypeChange(t.value)}
            className={cn(
              "h-8 rounded text-sm font-medium transition-colors",
              t.value === orderType
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ---- Side, priced live: BUY at the ask, SELL at the bid ---- */}
      <div className="grid grid-cols-2 gap-2">
        <SideButton
          label="Buy"
          price={quote?.ask}
          active={side === "buy"}
          tone="profit"
          onClick={() => onSideChange("buy")}
        />
        <SideButton
          label="Sell"
          price={quote?.bid}
          active={side === "sell"}
          tone="loss"
          onClick={() => onSideChange("sell")}
        />
      </div>

      {/* ---- Coming in piece 2 ---- */}
      <div className="border-border text-muted rounded-lg border border-dashed p-4 text-sm leading-relaxed">
        <p className="text-foreground font-medium">Risk calculator</p>
        <p className="mt-1">
          Stop loss, take profit, risk per trade and automatic position size arrive in the next
          step.
        </p>
      </div>

      <button
        type="button"
        disabled
        title="Order placement arrives with the paper-trading engine"
        className={cn(
          "h-12 rounded-md text-sm font-semibold text-white opacity-50",
          side === "buy" ? "bg-profit" : "bg-loss",
        )}
      >
        Place {side.toUpperCase()} order
      </button>
    </div>
  );
}

function SideButton({
  label,
  price,
  active,
  tone,
  onClick,
}: {
  label: string;
  price: number | undefined;
  active: boolean;
  tone: "profit" | "loss";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-md border px-3 py-2 text-left transition-colors",
        active
          ? tone === "profit"
            ? "border-profit bg-profit/10"
            : "border-loss bg-loss/10"
          : "border-border hover:bg-foreground/5",
      )}
    >
      <span
        className={cn(
          "block text-xs font-semibold uppercase",
          tone === "profit" ? "text-profit" : "text-loss",
        )}
      >
        {label}
      </span>
      <span className="tabular block text-sm font-semibold">
        {price === undefined ? "—" : formatQuote(price)}
      </span>
    </button>
  );
}
