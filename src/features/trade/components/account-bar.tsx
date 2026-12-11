"use client";
/**
 * Top bar of the Trade page, laid out like EdgeFlo's:
 *
 *   [BTC] BTC/USD 59,712 ▾  Paper     Balance   Open P&L   Equity    Margin health ▾   [Trade] [⇥]
 *         Bitcoin  −2.31%             $10,000   +$0.00     $10,000   N/A

 * The symbol box at the top left picks the market (like TradingView's).
 *
 * Four numbers with room to breathe, like EdgeFlo. Margin used, free margin
 * and margin level live in the "Margin health" dropdown; the daily loss
 * guardrail lives in the order panel. Open P&L and Equity move with every
 * tick; each label has a clickable (i) explaining it.
 */
import { ChevronDown, PanelRightClose, PanelRightOpen, Target } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { HIDDEN_MONEY, useHideMoney } from "../hide-money";
import { cn } from "@/lib/utils";
import { freeMargin, positionMargin, usedMargin, usePaperAccount } from "../paper-engine";
import { useOpenPnl } from "../use-open-pnl";
import { AccountMenu } from "./account-menu";
import { AlertSettingsMenu } from "./alert-settings";
import { MarketPicker } from "./market-picker";
import { RoutineButton } from "./routine-banner";
import { WorkModeSwitch } from "./work-mode";

/** The loss you last answered "revenge trade, or stay disciplined?" for (its close time). */
export const REVENGE_ANSWERED_PREF = "jaguar-revenge-answered";

export function AccountBar({
  afterLoss = false,
  orderPanelOpen,
  onOrderPanelChange,
  planOpen,
  onPlanChange,
  symbol,
  priceAlerts,
  onSymbolChange,
  extra,
  showRoutine,
}: {
  /** The checklist button: not during a challenge, which shows its own strip. */
  showRoutine?: boolean;
  /** Just after a loss: the Trade button goes lighter (the question comes on click). */
  afterLoss?: boolean;
  /** Shown right after the market box (the timeframes when the chart's top bar is hidden). */
  extra?: React.ReactNode;
  orderPanelOpen: boolean;
  onOrderPanelChange: (open: boolean) => void;
  /** Your whole plan in a panel beside the chart. */
  planOpen: boolean;
  onPlanChange: (open: boolean) => void;
  /** The market on the (active) chart; picked from the top-left symbol box. */
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  /** For the bell's Price alerts tab: the chart's live price, and "click the chart" mode. */
  priceAlerts?: { symbol: string; price: number | undefined; onPickOnChart: () => void };
}) {
  const account = usePaperAccount();
  const openPnl = useOpenPnl();

  const [hide] = useHideMoney();
  return (
    <header className="border-border bg-surface relative z-30 flex h-11 shrink-0 items-center gap-3 border-b px-3 lg:gap-6 lg:px-4">
      {/* Market (and the timeframe, when the chart toolbar is folded) keep their size;
          the money figures take what is left and never slide under them. */}
      <div className="flex shrink-0 items-center gap-2">
        <h1 className="sr-only">Trading</h1>
        <MarketPicker variant="header" symbol={symbol} onChange={onSymbolChange} />
        {extra}
      </div>

      {/* A figure that doesn't fit drops to a second, hidden line: never half a number. */}
      <dl className="flex h-9 min-w-0 flex-1 flex-wrap content-start items-center justify-center-safe gap-x-5 gap-y-4 overflow-hidden whitespace-nowrap xl:gap-8 2xl:gap-10">
        <Stat
          label="Balance"
          info={
            <>
              <p>
                The <b>cash</b> in your paper account. It only changes when a trade <b>closes</b>:
                profits are added, losses are taken away.
              </p>
              <p>
                Open trades don&apos;t change it until you close them; that&apos;s what Open P&L and
                Equity show.
              </p>
            </>
          }
        >
          {hide ? HIDDEN_MONEY : formatMoney(account.balance)}
        </Stat>
        <Stat
          label="Open P&L"
          info={
            <>
              <p>
                How much your <b>open</b> trades are up or down right now, updated with every price
                tick.
              </p>
              <p>
                A new trade starts slightly <b>negative</b>: you buy at the higher (ask) price but
                would close at the lower (bid) price. That gap is the spread, your trading cost.
              </p>
            </>
          }
        >
          <span className={cn(openPnl > 0 && "text-profit", openPnl < 0 && "text-loss")}>
            {hide ? HIDDEN_MONEY : `${openPnl > 0 ? "+" : ""}${formatMoney(openPnl)}`}
          </span>
        </Stat>
        {/* Tablets: only Balance and Open P&L fit; the rest shows from laptop width. */}
        <div className={cn("hidden", extra ? "2xl:contents" : "lg:contents")}>
          <Stat
            label="Equity"
            info={
              <>
                <p>
                  <b>Balance + Open P&L</b>: what your account would be worth if you closed
                  everything right now.
                </p>
                <p>Example: balance $10,000 and a trade up $35 means equity $10,035.</p>
              </>
            }
          >
            {hide ? HIDDEN_MONEY : formatMoney(account.balance + openPnl)}
          </Stat>
          <MarginHealth
            used={usedMargin(account)}
            positions={positionMargin(account)}
            free={freeMargin(account, openPnl)}
            equity={account.balance + openPnl}
          />
        </div>
      </dl>

      <div className="flex shrink-0 items-center gap-1.5">
        <WorkModeSwitch />
        {showRoutine && <RoutineButton />}
        <AlertSettingsMenu priceAlerts={priceAlerts} />
        <AccountMenu />
        <button
          type="button"
          onClick={() => onPlanChange(!planOpen)}
          aria-pressed={planOpen}
          title={planOpen ? "Close my plan" : "Read your whole plan beside the chart"}
          className={cn(
            "border-border flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
            planOpen ? "bg-foreground/[0.06] text-foreground" : "text-muted hover:text-foreground",
          )}
        >
          <Target className="size-3.5" /> <span className="max-lg:sr-only">My plan</span>
        </button>
        {!orderPanelOpen && (
          <button
            type="button"
            onClick={() => onOrderPanelChange(true)}
            title={
              afterLoss
                ? "You just lost a trade: take a breath before the next one"
                : "Open the order panel"
            }
            className={cn(
              "h-8 rounded-md px-4 text-[12px] font-semibold transition-colors",
              afterLoss
                ? "border-brand/50 text-brand-ink bg-brand/10 hover:bg-brand/20 border"
                : "bg-brand text-brand-foreground hover:bg-brand/90",
            )}
          >
            Trade
          </button>
        )}
        <button
          type="button"
          onClick={() => onOrderPanelChange(!orderPanelOpen)}
          aria-label={orderPanelOpen ? "Hide order panel" : "Show order panel"}
          title={orderPanelOpen ? "Hide order panel" : "Show order panel"}
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 place-items-center rounded-md"
        >
          {orderPanelOpen ? (
            <PanelRightClose className="size-4" />
          ) : (
            <PanelRightOpen className="size-4" />
          )}
        </button>
      </div>
    </header>
  );
}

function Stat({
  label,
  info,
  children,
}: {
  label: string;
  info: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted flex items-center gap-1 text-[10.5px]">
        {label}
        <InfoTip title={label} align="left">
          {info}
        </InfoTip>
      </dt>
      <dd className="tabular text-[12px] font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}

/**
 * "Margin health ▾": the MT4/MT5 margin level (equity / margin used x 100%)
 * as a simple status, with the details in a dropdown.
 *   no open trades  -> N/A
 *   >= 500%          -> Healthy
 *   200 - 500%       -> OK
 *   < 200%           -> Low (real brokers start closing trades around 50%)
 */
function MarginHealth({
  used,
  positions,
  free,
  equity,
}: {
  used: number;
  /** Margin of open positions only: margin level ignores pending orders, like brokers. */
  positions: number;
  free: number;
  equity: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const level = positions > 0 ? (equity / positions) * 100 : null;
  const status =
    level === null
      ? { label: "N/A", cls: "text-muted" }
      : level >= 500
        ? { label: "Healthy", cls: "text-profit" }
        : level >= 200
          ? { label: "OK", cls: "text-brand-ink" }
          : { label: "Low", cls: "text-loss" };

  return (
    <div ref={ref} className="relative">
      <dt className="text-muted text-[10.5px]">Margin health</dt>
      <dd>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="hover:bg-foreground/5 -mx-1 flex items-center gap-1 rounded px-1 text-[12px] font-semibold"
        >
          <span className={status.cls}>{status.label}</span>
          {level !== null && (
            <span className="text-muted tabular font-normal">{Math.round(level)}%</span>
          )}
          <ChevronDown
            className={cn("text-muted size-3.5 transition-transform", open && "rotate-180")}
          />
        </button>
      </dd>

      {open && (
        <div className="border-border bg-surface animate-fade-up absolute top-full right-0 z-50 mt-2 w-80 rounded-lg border p-3 shadow-xl">
          <dl className="space-y-2 text-[12px]">
            <div className="flex justify-between">
              <dt className="text-muted">Margin used</dt>
              <dd className="tabular font-semibold">{formatMoney(used)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Free margin</dt>
              <dd className="tabular font-semibold">{formatMoney(free)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Margin level</dt>
              <dd className={cn("tabular font-semibold", status.cls)}>
                {level === null ? "N/A" : `${Math.round(level)}%`}
              </dd>
            </div>
          </dl>
          <div className="text-muted border-border [&_b]:text-foreground mt-3 space-y-1.5 border-t pt-3 text-[12px] leading-relaxed">
            <p>
              <b>Margin used</b>: money locked to hold your open trades and pending orders (position
              value ÷ leverage). You get it back when they close.
            </p>
            <p>
              <b>Free margin</b> = equity − margin used: what&apos;s left for new trades. It rises
              when your trades are in profit.
            </p>
            <p>
              <b>Margin level</b> = equity ÷ margin used × 100%. Higher is safer. On real brokers,
              below about 100% you can&apos;t open new trades, and at 50% they start closing your
              trades for you, biggest loss first (a &quot;stop out&quot;). Jaguar does the same at
              50%. Your stop losses protect you here first.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
