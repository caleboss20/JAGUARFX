"use client";
/**
 * "How this trade works": a beginner walkthrough of the current order ticket,
 * using the trader's LIVE numbers, plus a small glossary.
 *
 *   1. Risk       you choose how much of the balance you can lose
 *   2. Stop       how far price can move against you before you're out
 *   3. Size       risk ÷ stop distance = how much to buy (the "lot")
 *   4. Margin     what the position costs; no leverage on paper, so it's the full value
 *   5. Outcome    what you make at the target vs. lose at the stop
 *   6. Fees
 *
 * Collapsed by default; the open/closed choice is remembered.
 */
import { GraduationCap } from "lucide-react";
import { formatMoney, formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FEE_RATE_PER_SIDE, type OrderType, type Side, type Ticket } from "../order-math";
import { useLocalPref } from "../use-local-pref";

const GLOSSARY = [
  {
    term: "Size / lots",
    text: "How much of the coin you buy or sell. In crypto it's counted in coins (0.08 BTC). In forex a 'lot' is a fixed bundle: 1 lot = 100,000 units, 0.01 = a micro lot.",
  },
  {
    term: "Margin",
    text: "Money set aside to hold the position. With no leverage it's the full position value; with 10× leverage it would be a tenth of it.",
  },
  {
    term: "Leverage",
    text: "Borrowing to hold a bigger position than your cash. It multiplies wins AND losses, so Jaguar's paper account doesn't use it.",
  },
  {
    term: "Stop loss / take profit",
    text: "Prices where the trade closes automatically: the stop caps your loss, the target banks your profit.",
  },
  {
    term: "R:R (risk : reward)",
    text: "What you could make compared with what you risk. 1:2 means you aim to win twice what you could lose.",
  },
  {
    term: "Limit vs stop order",
    text: "Limit: wait for a BETTER price (buy lower / sell higher). Stop: wait for a breakout (buy higher / sell lower).",
  },
];

export function TradeExplainer({
  ticket,
  entry,
  stopLoss,
  takeProfit,
  riskPercent,
  balance,
  side,
  orderType,
  asset,
}: {
  ticket: Ticket;
  entry: number | undefined;
  stopLoss: number | undefined;
  takeProfit: number | undefined;
  riskPercent: number | undefined;
  balance: number;
  side: Side;
  orderType: OrderType;
  asset: string;
}) {
  const [open, setOpen] = useLocalPref<boolean>("jaguar-trade-explainer-open", false);
  const ready = entry !== undefined && stopLoss !== undefined && ticket.size > 0;
  const buy = side === "buy";

  return (
    <section className="border-brand/30 bg-brand/5 rounded-lg border">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
      >
        <GraduationCap className="text-brand-ink size-4 shrink-0" />
        <span className="flex-1 text-[12.5px] font-semibold">How this trade works</span>
        <span className="text-muted text-[11px]">{open ? "Hide" : "Explain"}</span>
      </button>

      {open && (
        <div className="border-brand/20 space-y-3 border-t px-3 pt-3 pb-3 text-[12px] leading-relaxed">
          {!ready ? (
            <p className="text-muted">
              Set a stop loss and your risk, and this will walk you through the numbers.
            </p>
          ) : (
            <ol className="space-y-2.5">
              <Step n={1} title="Your risk">
                You chose to risk <b>{riskPercent}%</b> of your {formatMoney(balance)} balance:{" "}
                <b>{formatMoney(ticket.riskAmount)}</b>. That&apos;s the most this trade can lose
                (plus fees).
              </Step>
              <Step n={2} title="Your stop">
                {orderType === "market" ? "You'd enter now at" : `Your ${orderType} entry is`}{" "}
                <b>{formatQuote(entry)}</b>. Your stop at <b>{formatQuote(stopLoss)}</b> is{" "}
                <b>{formatQuote(Math.abs(entry - stopLoss))}</b> (
                {((Math.abs(entry - stopLoss) / entry) * 100).toFixed(2)}%){" "}
                {buy ? "below" : "above"} it.
              </Step>
              <Step n={3} title="Your size (the lot)">
                Jaguar works it out for you: {formatMoney(ticket.riskAmount)} ÷{" "}
                {formatQuote(Math.abs(entry - stopLoss))} per {asset} ={" "}
                <b>
                  {ticket.size.toFixed(ticket.sizeDecimals)} {asset}
                </b>
                . A wider stop means a smaller size, so the risk stays{" "}
                {formatMoney(ticket.riskAmount)}.
              </Step>
              <Step n={4} title="Position value & margin">
                {buy ? "Buying" : "Selling"} {ticket.size.toFixed(ticket.sizeDecimals)} {asset} at{" "}
                {formatQuote(entry)} is worth <b>{formatMoney(ticket.notional)}</b>. With no
                leverage that full amount is your margin, so it must fit in your balance (
                {Math.round((ticket.notional / balance) * 100)}% of it here).
              </Step>
              <Step n={5} title="What can happen">
                {takeProfit !== undefined && ticket.rewardAtTarget !== undefined ? (
                  <>
                    Price reaches your target at {formatQuote(takeProfit)}:{" "}
                    <b className="text-profit">+{formatMoney(ticket.rewardAtTarget)}</b>
                    {ticket.riskReward !== undefined &&
                      ` (${ticket.riskReward.toFixed(1)}× your risk)`}
                    . Price hits your stop:{" "}
                    <b className="text-loss">−{formatMoney(ticket.lossAtStop)}</b>.
                  </>
                ) : (
                  <>
                    Price hits your stop:{" "}
                    <b className="text-loss">−{formatMoney(ticket.lossAtStop)}</b>. With no take
                    profit you&apos;ll close the winner yourself.
                  </>
                )}
              </Step>
              <Step n={6} title="Fees">
                About <b>{formatMoney(ticket.estimatedFees)}</b>:{" "}
                {(FEE_RATE_PER_SIDE * 100).toFixed(1)}% when you enter and{" "}
                {(FEE_RATE_PER_SIDE * 100).toFixed(1)}% when you exit.
              </Step>
            </ol>
          )}

          <details className="group border-brand/20 border-t pt-2.5">
            <summary className="text-brand-ink cursor-pointer list-none text-[11.5px] font-semibold">
              <span className="group-open:hidden">Show the words explained ▸</span>
              <span className="hidden group-open:inline">Hide the words ▾</span>
            </summary>
            <dl className="mt-2 space-y-2">
              {GLOSSARY.map((g) => (
                <div key={g.term}>
                  <dt className="font-semibold">{g.term}</dt>
                  <dd className="text-muted">{g.text}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      )}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span
        className={cn(
          "bg-brand text-brand-foreground mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold",
        )}
      >
        {n}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="text-muted [&_b]:text-foreground">{children}</span>
      </span>
    </li>
  );
}
