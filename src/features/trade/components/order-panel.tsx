"use client";
/**
 * The order panel (right column of the Trade workspace), modelled on EdgeFlo.
 *
 *   Order                                      [>>]  collapse to a slim rail
 *   Trading open · Within all guardrails   0 / 5 trades
 *   [ Symbol ▾ ]
 *   [ Market | Limit | Stop ]
 *   [ BUY @ ask ][ SELL @ bid ]              live prices, picks the side
 *   ── Levels ──  entry (limit/stop) · stop loss · take profit
 *   ── Size ────  risk % in  ->  size out (auto)
 *   ── Result ──  R:R bar (risk vs reward) · estimated fees
 *   [ Place BUY order · 0.0123 BTC @ market ]   (sticky at the bottom)
 *
 * All numbers come from computeTicket() (order-math.ts). The workspace owns
 * the ticket state because the chart draws the same entry / SL / TP lines.
 * Errors appear right under the field they belong to; errors block the
 * order, warnings only inform. Placing the order arrives with the
 * paper-trading engine (piece 3).
 */
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Minus,
  OctagonX,
  PanelRightClose,
  Plus,
} from "lucide-react";
import { useId, useState } from "react";
import { formatMoney, formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TICKER_SYMBOLS } from "@/features/market/symbols";
import type { BookTicker } from "@/features/market/use-book-ticker";
import { DEFAULT_GUARDRAILS } from "../paper-account";
import {
  FEE_RATE_PER_SIDE,
  priceStep,
  type OrderType,
  type Side,
  type Ticket,
  type TicketField,
  type TicketIssue,
} from "../order-math";

/** What the user typed. Strings, so half-typed numbers ("59,7") don't fight the input. */
export type TicketFields = Record<TicketField, string>;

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
  fields,
  onFieldsChange,
  entry,
  ticket,
  onCollapse,
}: {
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  side: Side;
  onSideChange: (side: Side) => void;
  orderType: OrderType;
  onOrderTypeChange: (type: OrderType) => void;
  quote: BookTicker | undefined;
  fields: TicketFields;
  onFieldsChange: (patch: Partial<TicketFields>) => void;
  /** The price this order would fill at (live for market orders). */
  entry: number | undefined;
  ticket: Ticket;
  onCollapse: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const market = TICKER_SYMBOLS.find((s) => s.symbol === symbol)!;
  const asset = market.displayName.split("/")[0];
  const step = entry ? priceStep(entry) : 1;
  const isBuy = side === "buy";

  const issueFor = (field: TicketField) => ticket.issues.find((i) => i.field === field);
  const generalIssues = ticket.issues.filter((i) => !i.field);

  /** "−0.50% · 298.62" away from the entry, shown under SL / TP. */
  const distance = (value: string) => {
    const n = Number(value);
    if (!entry || !value || !(n > 0)) return undefined;
    const pct = ((n - entry) / entry) * 100;
    return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}% · ${formatQuote(Math.abs(n - entry))}`;
  };

  return (
    <div className="flex h-full flex-col">
      {/* ---- Header ---- */}
      <div className="border-border flex h-12 shrink-0 items-center justify-between border-b pr-2 pl-4">
        <h2 className="text-sm font-semibold">New order</h2>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse order panel"
          title="Collapse order panel"
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 place-items-center rounded-md"
        >
          <PanelRightClose className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* ---- Guardrail status ---- */}
        <div className="bg-surface-raised flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="bg-profit/15 text-profit rounded-full px-2 py-0.5 font-semibold">
              Trading open
            </span>
            <span className="text-muted flex items-center gap-1">
              <Check className="size-3.5" /> Within guardrails
            </span>
          </div>
          <span className="text-muted tabular whitespace-nowrap">
            <span className="text-foreground font-semibold">0</span> /{" "}
            {DEFAULT_GUARDRAILS.maxTradesPerDay} trades
          </span>
        </div>

        {/* ---- Market + order type + side ---- */}
        <div className="space-y-3">
          <label className="relative block">
            <span className="sr-only">Market</span>
            <select
              value={symbol}
              onChange={(e) => onSymbolChange(e.target.value)}
              className="border-border bg-surface hover:border-foreground/30 h-11 w-full appearance-none rounded-lg border pr-9 pl-3 font-semibold transition-colors"
            >
              {TICKER_SYMBOLS.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.displayName} · {s.name}
                </option>
              ))}
            </select>
            <ChevronDown className="text-muted pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
          </label>

          <div
            role="tablist"
            aria-label="Order type"
            className="bg-surface-raised grid grid-cols-3 rounded-lg p-1"
          >
            {ORDER_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={t.value === orderType}
                onClick={() => onOrderTypeChange(t.value)}
                className={cn(
                  "h-8 rounded-md text-sm font-medium transition-colors",
                  t.value === orderType
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <SideButton
              label="Buy"
              price={quote?.ask}
              active={isBuy}
              tone="profit"
              onClick={() => onSideChange("buy")}
            />
            <SideButton
              label="Sell"
              price={quote?.bid}
              active={!isBuy}
              tone="loss"
              onClick={() => onSideChange("sell")}
            />
          </div>
        </div>

        {/* ---- Levels ---- */}
        <Section title="Levels">
          {orderType !== "market" && (
            <PriceField
              label={orderType === "limit" ? "Limit price" : "Stop price"}
              value={fields.entryPrice}
              step={step}
              issue={issueFor("entryPrice")}
              onChange={(v) => onFieldsChange({ entryPrice: v })}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <PriceField
              label="Stop loss"
              tone="loss"
              value={fields.stopLoss}
              step={step}
              hint={distance(fields.stopLoss)}
              issue={issueFor("stopLoss")}
              onChange={(v) => onFieldsChange({ stopLoss: v })}
            />
            <PriceField
              label="Take profit"
              tone="profit"
              value={fields.takeProfit}
              step={step}
              hint={distance(fields.takeProfit) ?? "Optional"}
              issue={issueFor("takeProfit")}
              onChange={(v) => onFieldsChange({ takeProfit: v })}
            />
          </div>
        </Section>

        {/* ---- Size: risk in, size out ---- */}
        <Section title="Size">
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Risk per trade"
              suffix="%"
              value={fields.riskPercent}
              hint={`${formatMoney(ticket.riskAmount)} · max ${DEFAULT_GUARDRAILS.maxRiskPerTradePercent}%`}
              issue={issueFor("riskPercent")}
              onChange={(v) => onFieldsChange({ riskPercent: v })}
            />
            <div>
              <span className="text-muted text-xs font-medium">Position size</span>
              <div className="bg-surface-raised tabular mt-1.5 flex h-10 items-center justify-between rounded-lg px-3 text-sm font-semibold">
                {ticket.size > 0 ? ticket.size.toFixed(ticket.sizeDecimals) : "—"}
                <span className="text-muted text-xs font-normal">{asset} · auto</span>
              </div>
              <span className="text-muted tabular mt-1.5 block text-xs">
                Value {formatMoney(ticket.notional)}
              </span>
            </div>
          </div>
        </Section>

        {/* ---- Result ---- */}
        <Section title="Risk : reward">
          <RiskRewardBar ticket={ticket} />
          <div className="text-muted flex justify-between text-xs">
            <span>Est. fees ({(FEE_RATE_PER_SIDE * 100).toFixed(1)}% in + out)</span>
            <span className="tabular">−{formatMoney(ticket.estimatedFees)}</span>
          </div>
        </Section>

        {generalIssues.length > 0 && (
          <ul className="space-y-2">
            {generalIssues.map((issue) => (
              <li key={issue.message}>
                <IssueNote issue={issue} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ---- Place (always visible at the bottom) ---- */}
      <div className="border-border shrink-0 border-t p-4">
        <button
          type="button"
          disabled={!ticket.ok}
          onClick={() => setSubmitted(true)}
          className={cn(
            "flex min-h-12 w-full flex-col items-center justify-center rounded-lg px-3 py-2 text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40",
            isBuy ? "bg-profit" : "bg-loss",
          )}
        >
          <span className="text-sm font-semibold">Place {side.toUpperCase()} order</span>
          {ticket.ok && entry && (
            <span className="tabular text-xs opacity-90">
              {ticket.size.toFixed(ticket.sizeDecimals)} {asset} @{" "}
              {orderType === "market" ? "market" : formatQuote(entry)}
            </span>
          )}
        </button>
        {submitted && ticket.ok && (
          <p className="text-muted mt-2 text-center text-xs" role="status">
            Order checked and ready. Placing paper orders arrives with the trading engine.
          </p>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-border space-y-3 border-t pt-4">
      <h3 className="text-muted text-[11px] font-semibold tracking-[0.12em] uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Inline error / warning, linked to its field with aria-describedby. */
function IssueNote({ issue, id }: { issue: TicketIssue; id?: string }) {
  const Icon = issue.level === "error" ? OctagonX : AlertTriangle;
  return (
    <p
      id={id}
      className={cn(
        "flex gap-1.5 rounded-md px-2.5 py-1.5 text-xs leading-snug",
        issue.level === "error" ? "bg-loss/10 text-loss" : "bg-brand/10 text-brand-ink",
      )}
    >
      <Icon className="mt-px size-3.5 shrink-0" />
      {issue.message}
    </p>
  );
}

/** Label + boxed input + hint or inline issue. Shared by the price and number fields. */
function FieldShell({
  label,
  tone,
  hint,
  issue,
  children,
}: {
  label: string;
  tone?: "profit" | "loss";
  hint?: string;
  issue?: TicketIssue;
  children: (ids: { describedBy?: string; invalid: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const invalid = issue?.level === "error";
  return (
    <div>
      <span
        className={cn(
          "text-xs font-medium",
          tone === "loss" ? "text-loss" : tone === "profit" ? "text-profit" : "text-muted",
        )}
      >
        {label}
      </span>
      <div
        className={cn(
          "bg-surface mt-1.5 flex h-10 items-center rounded-lg border transition-colors",
          invalid
            ? "border-loss"
            : "border-border focus-within:border-foreground/40 hover:border-foreground/25",
        )}
      >
        {children({ describedBy: issue ? id : undefined, invalid })}
      </div>
      {issue ? (
        <div className="mt-1.5">
          <IssueNote issue={issue} id={id} />
        </div>
      ) : (
        hint && <span className="text-muted tabular mt-1.5 block truncate text-xs">{hint}</span>
      )}
    </div>
  );
}

/** Price input with − / + steppers. */
function PriceField({
  label,
  value,
  step,
  hint,
  issue,
  tone,
  onChange,
}: {
  label: string;
  value: string;
  step: number;
  hint?: string;
  issue?: TicketIssue;
  tone?: "profit" | "loss";
  onChange: (value: string) => void;
}) {
  const nudge = (dir: 1 | -1) => {
    const n = Number(value);
    if (!(n > 0)) return;
    const next = n + dir * step;
    onChange(next.toFixed(priceDecimals(next)));
  };
  const stepper = "text-muted hover:text-foreground grid h-full w-8 shrink-0 place-items-center";
  return (
    <FieldShell label={label} tone={tone} hint={hint} issue={issue}>
      {({ describedBy, invalid }) => (
        <>
          <button
            type="button"
            onClick={() => nudge(-1)}
            aria-label={`Lower ${label}`}
            className={stepper}
          >
            <Minus className="size-3.5" />
          </button>
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/,/g, ""))}
            aria-label={label}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="tabular w-full min-w-0 bg-transparent text-center text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => nudge(1)}
            aria-label={`Raise ${label}`}
            className={stepper}
          >
            <Plus className="size-3.5" />
          </button>
        </>
      )}
    </FieldShell>
  );
}

/** Plain number input with a unit suffix (e.g. risk %). */
function NumberField({
  label,
  suffix,
  value,
  hint,
  issue,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  hint?: string;
  issue?: TicketIssue;
  onChange: (value: string) => void;
}) {
  return (
    <FieldShell label={label} hint={hint} issue={issue}>
      {({ describedBy, invalid }) => (
        <div className="flex w-full items-center px-3">
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/,/g, "."))}
            aria-label={label}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="tabular w-full min-w-0 bg-transparent text-sm outline-none"
          />
          <span className="text-muted text-sm">{suffix}</span>
        </div>
      )}
    </FieldShell>
  );
}

/** "1 : 2.0" with a bar split into risk (red) and reward (green), sized by $ amount. */
function RiskRewardBar({ ticket }: { ticket: Ticket }) {
  const { lossAtStop, rewardAtTarget, riskReward } = ticket;
  const total = lossAtStop + (rewardAtTarget ?? 0);
  const riskShare = total > 0 && rewardAtTarget !== undefined ? (lossAtStop / total) * 100 : 50;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-muted text-xs">Ratio</span>
        <span className="tabular text-base font-semibold">
          {riskReward !== undefined ? `1 : ${riskReward.toFixed(1)}` : "—"}
        </span>
      </div>
      <div className="mt-2 flex h-10 overflow-hidden rounded-lg text-xs font-semibold">
        <div
          className="bg-loss/15 text-loss flex min-w-fit flex-col justify-center px-2.5"
          style={{ width: `${riskShare}%` }}
        >
          <span className="text-[10px] font-medium opacity-80">Risk</span>
          <span className="tabular">−{formatMoney(lossAtStop)}</span>
        </div>
        <div className="bg-profit/15 text-profit flex flex-1 flex-col items-end justify-center px-2.5">
          <span className="text-[10px] font-medium opacity-80">Reward</span>
          <span className="tabular">
            {rewardAtTarget !== undefined ? `+${formatMoney(rewardAtTarget)}` : "No target"}
          </span>
        </div>
      </div>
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
        "rounded-lg border px-3 py-2.5 text-left transition-colors",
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
