"use client";
/**
 * Inside "Close your trade?", when it's in profit and hasn't reached its
 * target: what happened the last times you closed a winner early. Did price
 * go on to your target, or to your stop? Calm and factual: it reminds you of
 * your own plan and record, then the choice is yours.
 */
import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/format";
import type { MirrorTrade } from "@/features/mirror/mirror";
import { leftAloneMany } from "@/features/mirror/left-alone-client";
import { leftAloneTotals } from "@/features/mirror/mistakes";
import { markPnl, usePaperAccount, type Position } from "../paper-engine";
import { levelsMath } from "./trade-plan-details";

const LOOK_BACK = 12;
const MIN_DECIDED = 3;

export function PatienceNote({ p, price }: { p: Position; price: number }) {
  const { closed } = usePaperAccount();
  const [record, setRecord] = useState<ReturnType<typeof leftAloneTotals> | null>(null);
  const pnl = markPnl(p, price);
  const planned = levelsMath(
    p,
    p.startSize ?? p.size,
    p.initialStopLoss ?? p.stopLoss,
    p.takeProfit,
  );
  const show = pnl > 0 && p.takeProfit !== undefined;

  useEffect(() => {
    if (!show) return;
    const past = (closed as MirrorTrade[])
      .filter((t) => t.reason === "manual" && t.pnl > 0 && t.takeProfit !== undefined)
      .sort((a, b) => b.closedAt - a.closedAt)
      .slice(0, LOOK_BACK);
    const ctl = new AbortController();
    void leftAloneMany(past, Date.now(), ctl.signal).then(({ results }) => {
      if (!ctl.signal.aborted) setRecord(leftAloneTotals(results));
    });
    return () => ctl.abort();
    // Once per dialog: your history doesn't change while it's open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  if (!show) return null;
  const nowR = planned.risk > 0 ? pnl / planned.risk : undefined;

  return (
    <span className="border-border mb-3 block rounded-lg border px-3 py-2.5 text-[12.5px] leading-relaxed">
      {nowR !== undefined && planned.rr !== undefined && (
        <span className="block">
          You&apos;re at <b>+{nowR.toFixed(1)}R</b> of the <b>+{planned.rr.toFixed(1)}R</b> you
          planned. Your stop and target are still in place.
        </span>
      )}
      {!record ? (
        <span className="text-muted mt-1 block">Checking your past early closes...</span>
      ) : record.decided >= MIN_DECIDED ? (
        <span className="mt-1 block">
          The last {record.decided} winners you closed early: <b>{record.toTarget}</b> went on to
          your target, <b>{record.toStop}</b> hit your stop.{" "}
          {record.cost > record.saved
            ? `Leaving them alone would have made ${formatMoney(record.cost - record.saved)} more. Your plan has been better than the urge to close.`
            : `Closing early has paid off for you (${formatMoney(record.saved - record.cost)} kept). Make sure it's the chart telling you, not nerves.`}
        </span>
      ) : (
        <span className="text-muted mt-1 block">
          After a few early closes, Jaguar shows here how often price went on to your target.
        </span>
      )}
      <span className="text-muted mt-1 block">
        Want to protect it instead? Close 50% below and let the rest run, or press Breakeven to move
        your stop to your entry.
      </span>
    </span>
  );
}
