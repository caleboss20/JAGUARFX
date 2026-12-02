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
import { PanelRightClose, PanelRightOpen, RotateCcw } from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DEFAULT_GUARDRAILS } from "../paper-account";
import { freeMargin, resetAccount, todayStats, usedMargin, usePaperAccount } from "../paper-engine";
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
    <header className="border-border bg-surface relative z-30 flex h-14 shrink-0 items-center gap-6 border-b px-5">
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

      <dl className="flex shrink-0 items-center gap-5">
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
        <Stat
          label="Margin"
          info={
            <>
              <p>
                Money <b>locked</b> to hold your open trades (and pending orders): position value ÷
                leverage.
              </p>
              <p>
                Example: a $5,000 BTC position at 10:1 locks <b>$500</b>. It&apos;s set when you
                open and doesn&apos;t move with profit or loss. You get it back when the trade
                closes.
              </p>
              <p>
                Margin is not a fee and not your risk: your stop loss decides how much you can lose.
              </p>
            </>
          }
        >
          {formatMoney(usedMargin(account))}
        </Stat>
        <Stat
          label="Free margin"
          info={
            <>
              <p>
                <b>Equity − Margin</b>: what&apos;s left for new trades.
              </p>
              <p>
                It drops when you open a trade (margin gets locked),{" "}
                <b>rises when your trades are in profit</b> and falls when they&apos;re losing.
              </p>
              <p>
                If a new trade needs more margin than this, Jaguar blocks it and shows you how to
                fix it.
              </p>
            </>
          }
        >
          {formatMoney(freeMargin(account, openPnl))}
        </Stat>
        <Stat
          label="Daily loss"
          info={
            <>
              <p>
                Losses from trades you <b>closed today</b>, against your daily limit.
              </p>
              <p>
                When it reaches the limit, trading <b>locks until tomorrow</b>. This guardrail stops
                revenge trading: one bad day can&apos;t turn into a blown account.
              </p>
            </>
          }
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
  info: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted flex items-center gap-1 text-[11px]">
        {label}
        <InfoTip
          title={label}
          align={label === "Daily loss" || label === "Free margin" ? "right" : "left"}
        >
          {info}
        </InfoTip>
      </dt>
      <dd className="tabular text-[12.5px] font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
