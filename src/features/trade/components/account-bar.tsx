"use client";
/**
 * Top bar of the Trade page, laid out like EdgeFlo's:
 *
 *   Trading                         Balance   Open P&L   Equity    Margin health ▾   [Trade] [⇥]
 *   Execute and manage paper trades $10,000   +$0.00     $10,000   N/A
 *
 * Four numbers with room to breathe, like EdgeFlo. Margin used, free margin
 * and margin level live in the "Margin health" dropdown; the daily loss
 * guardrail lives in the order panel. Open P&L and Equity move with every
 * tick; each label has a clickable (i) explaining it.
 */
import { ChevronDown, PanelRightClose, PanelRightOpen, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DEFAULT_GUARDRAILS, maxDailyLoss, STARTING_BALANCE_OPTIONS } from "../paper-account";
import {
  freeMargin,
  positionMargin,
  resetAccount,
  usedMargin,
  usePaperAccount,
} from "../paper-engine";
import { useOpenPnl } from "../use-open-pnl";
import { AlertSettingsMenu } from "./alert-settings";
import { confirmAction } from "./confirm-dialog";

export function AccountBar({
  orderPanelOpen,
  onOrderPanelChange,
}: {
  orderPanelOpen: boolean;
  onOrderPanelChange: (open: boolean) => void;
}) {
  const account = usePaperAccount();
  const openPnl = useOpenPnl();

  return (
    <header className="border-border bg-surface relative z-30 flex h-14 shrink-0 items-center gap-6 border-b px-5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[14px] leading-tight font-semibold tracking-tight">Trading</h1>
          <span className="bg-brand/15 text-brand-ink rounded-full px-2 py-0.5 text-[10.5px] font-semibold">
            Paper
          </span>
        </div>
        <p className="text-muted truncate text-[10.5px]">
          Execute and manage your paper trades with live charts and guardrails.
        </p>
      </div>

      <dl className="flex shrink-0 items-center gap-10">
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
          {formatMoney(account.balance)}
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
            {openPnl > 0 ? "+" : ""}
            {formatMoney(openPnl)}
          </span>
        </Stat>
        <Stat
          label="Equity"
          info={
            <>
              <p>
                <b>Balance + Open P&L</b>: what your account would be worth if you closed everything
                right now.
              </p>
              <p>Example: balance $10,000 and a trade up $35 means equity $10,035.</p>
            </>
          }
        >
          {formatMoney(account.balance + openPnl)}
        </Stat>
        <MarginHealth
          used={usedMargin(account)}
          positions={positionMargin(account)}
          free={freeMargin(account, openPnl)}
          equity={account.balance + openPnl}
        />
      </dl>

      <div className="flex shrink-0 items-center gap-1.5">
        <AlertSettingsMenu />
        <NewAccountMenu />
        {!orderPanelOpen && (
          <button
            type="button"
            onClick={() => onOrderPanelChange(true)}
            className="bg-brand text-brand-foreground hover:bg-brand/90 h-9 rounded-md px-4 text-[12px] font-semibold transition-colors"
          >
            Trade
          </button>
        )}
        <button
          type="button"
          onClick={() => onOrderPanelChange(!orderPanelOpen)}
          aria-label={orderPanelOpen ? "Hide order panel" : "Show order panel"}
          title={orderPanelOpen ? "Hide order panel" : "Show order panel"}
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-9 place-items-center rounded-md"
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
              below about 100% you can&apos;t open new trades, and around 50% they start closing
              your trades for you (a &quot;stop out&quot;). Your stop losses protect you here first.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** "New account": pick a starting balance ($10 to $1M) and start a fresh paper account. */
function NewAccountMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  async function start(amount: number) {
    setOpen(false);
    const ok = await confirmAction({
      title: `Start a new account with ${formatMoney(amount)}?`,
      body: (
        <>
          Your current paper account, open positions, pending orders and trade history are deleted.
          Your daily loss limit becomes <b>{formatMoney(maxDailyLoss(amount))}</b> (
          {DEFAULT_GUARDRAILS.dailyLossPercent}% of the new balance).
        </>
      ),
      confirmLabel: "Start new account",
      cancelLabel: "Keep my account",
      tone: "loss",
    });
    if (ok) resetAccount(amount);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Start a new paper account"
        className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-9 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium"
      >
        <RotateCcw className="size-4" />
        New account
      </button>
      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-2 w-64 rounded-lg border p-3 shadow-xl">
          <p className="text-[12px] font-semibold">Starting balance</p>
          <p className="text-muted mt-1 text-[10.5px] leading-snug">
            Practise with what you&apos;d really deposit. Guardrails scale with it.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {STARTING_BALANCE_OPTIONS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => void start(a)}
                className="border-border hover:border-brand hover:bg-brand/10 tabular h-8 rounded-md border text-[12px] font-semibold"
              >
                {a >= 1_000_000 ? "$1M" : a >= 1_000 ? `$${a / 1_000}k` : `$${a}`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
