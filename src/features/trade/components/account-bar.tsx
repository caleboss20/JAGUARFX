"use client";
/**
 * Top bar of the Trade page, laid out like EdgeFlo's:
 *
 *   Trading                              Balance  Open P&L  Equity  Daily loss  [ Trade ] [⇥]
 *   Execute and manage paper trades…     $10,000  +$0.00    $10,000 $0 / $250
 *
 * Numbers are live: Open P&L and Equity move with every price tick, Daily loss
 * with every closed trade. Each label has an (i) explaining it. The Trade
 * button opens the order panel; the last icon folds / unfolds it.
 */
import { Info, PanelRightClose, PanelRightOpen, RotateCcw } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DEFAULT_GUARDRAILS } from "../paper-account";
import { resetAccount, todayStats, usePaperAccount } from "../paper-engine";
import { useOpenPnl } from "../use-open-pnl";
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
  const today = todayStats(account);
  const lossPct = (today.lossUsed / DEFAULT_GUARDRAILS.maxDailyLoss) * 100;

  return (
    <header className="border-border bg-surface flex h-14 shrink-0 items-center gap-6 border-b px-5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[15px] leading-tight font-semibold tracking-tight">Trading</h1>
          <span className="bg-brand/15 text-brand-ink rounded-full px-2 py-0.5 text-[11px] font-semibold">
            Paper
          </span>
        </div>
        <p className="text-muted truncate text-[11px]">
          Execute and manage your paper trades with live charts and guardrails.
        </p>
      </div>

      <dl className="flex shrink-0 items-center gap-7">
        <Stat label="Balance" info="Cash in your paper account, after closed trades and fees.">
          {formatMoney(account.balance)}
        </Stat>
        <Stat label="Open P&L" info="Unrealised profit or loss of your open positions, live.">
          <span className={cn(openPnl > 0 && "text-profit", openPnl < 0 && "text-loss")}>
            {openPnl > 0 ? "+" : ""}
            {formatMoney(openPnl)}
          </span>
        </Stat>
        <Stat label="Equity" info="Balance plus open P&L: what the account is worth right now.">
          {formatMoney(account.balance + openPnl)}
        </Stat>
        <Stat
          label="Daily loss"
          info={`Losses taken today. At ${formatMoney(DEFAULT_GUARDRAILS.maxDailyLoss)} trading locks until tomorrow.`}
        >
          <span className="flex items-center gap-2">
            <span className={cn(today.lossUsed > 0 && "text-loss")}>
              {formatMoney(today.lossUsed)}
              <span className="text-muted font-normal">
                {" "}
                / {formatMoney(DEFAULT_GUARDRAILS.maxDailyLoss)}
              </span>
            </span>
            <span className="bg-surface-raised h-1.5 w-12 overflow-hidden rounded-full">
              <span
                className="bg-loss block h-full rounded-full"
                style={{ width: `${Math.min(100, lossPct)}%` }}
              />
            </span>
          </span>
        </Stat>
      </dl>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            void confirmAction({
              title: "Reset your paper account?",
              body: (
                <>
                  Your balance goes back to <b>$10,000</b> and every open position, pending order
                  and trade in your history is deleted. This can&apos;t be undone.
                </>
              ),
              confirmLabel: "Reset account",
              cancelLabel: "Keep my account",
              tone: "loss",
            }).then((ok) => ok && resetAccount());
          }}
          aria-label="Reset paper account"
          title="Reset paper account"
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-9 place-items-center rounded-md"
        >
          <RotateCcw className="size-4" />
        </button>
        {!orderPanelOpen && (
          <button
            type="button"
            onClick={() => onOrderPanelChange(true)}
            className="bg-brand text-brand-foreground hover:bg-brand/90 h-9 rounded-md px-4 text-[12.5px] font-semibold transition-colors"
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
  info: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted flex items-center gap-1 text-[11px]">
        {label}
        <span title={info} aria-label={info} className="cursor-help">
          <Info className="size-3" />
        </span>
      </dt>
      <dd className="tabular text-[12.5px] font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
