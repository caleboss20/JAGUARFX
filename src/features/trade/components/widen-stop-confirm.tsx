"use client";
/**
 * Any account: before a stop moves further away, show what it costs and ask.
 * "This trade can now lose $82 instead of $35." Like a real broker you may do
 * it; Jaguar makes the extra risk visible first. Past your plan's risk per
 * trade it is blocked in the engine (or, if your plan only warns, flagged
 * here). Apex never past 2%. Every move is noted on the trade for the journal.
 */
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { marketInfo } from "@/features/market/symbols";
import { setWidenAsker, updatePosition, type WidenRequest } from "../paper-engine";

export function WidenStopConfirm() {
  const [req, setReq] = useState<WidenRequest | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setWidenAsker(setReq);
    return () => setWidenAsker(null);
  }, []);

  useEffect(() => {
    if (req && !ref.current?.open) ref.current?.showModal();
  }, [req]);

  function close() {
    ref.current?.close();
    setReq(null);
  }

  if (!req) return null;
  const extra = req.lossAfter - req.lossBefore;
  const pct = (n: number) => `${((n / req.balance) * 100).toFixed(1)}%`;
  const name = marketInfo(req.symbol)?.displayName ?? req.symbol;

  return (
    <dialog
      ref={ref}
      onClose={() => setReq(null)}
      aria-label="Move your stop further away?"
      className="border-border bg-surface text-foreground m-auto w-[380px] max-w-[calc(100vw-2rem)] rounded-2xl border p-5 backdrop:bg-black/40"
    >
      <p className="text-[15px] font-semibold">Move your stop further away?</p>
      <p className="text-muted mt-1 text-[12.5px]">{name}</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="border-border rounded-lg border p-3">
          <p className="text-muted text-[11.5px]">Could lose now</p>
          <p className="tabular text-[17px] font-semibold">{formatMoney(req.lossBefore)}</p>
          <p className="text-muted tabular text-[11.5px]">{pct(req.lossBefore)} of balance</p>
        </div>
        <div className="border-loss/40 rounded-lg border p-3">
          <p className="text-muted text-[11.5px]">Could lose after</p>
          <p className="text-loss tabular text-[17px] font-semibold">
            {formatMoney(req.lossAfter)}
          </p>
          <p className="text-muted tabular text-[11.5px]">{pct(req.lossAfter)} of balance</p>
        </div>
      </div>

      {req.limit && req.limit.pct < 100 && (
        <p
          className={
            req.limit.over
              ? "border-loss/40 text-loss mt-3 rounded-lg border px-3 py-2 text-[12.5px] font-medium"
              : "text-muted mt-3 text-[12.5px]"
          }
        >
          {req.limit.over
            ? `This goes past ${req.limit.fromPlan ? "your plan's" : "Jaguar's safe"} limit of ${req.limit.pct}% a trade (${formatMoney(req.limit.usd)}). Your plan is set to warn you, so the choice is yours.`
            : `Still within ${req.limit.fromPlan ? "your plan's" : "Jaguar's safe"} limit of ${req.limit.pct}% a trade (${formatMoney(req.limit.usd)}).`}
        </p>
      )}
      <p className="mt-3 text-[12.5px] leading-relaxed">
        That&apos;s <span className="tabular font-semibold">{formatMoney(extra)}</span> more than
        you planned. Moving a stop &quot;just a bit&quot;, again and again, is how small losses
        become big ones. If you move it, it&apos;s noted in your journal.
      </p>

      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={close}
          autoFocus
          className="bg-foreground text-background h-9 rounded-lg px-4 text-[13px] font-medium"
        >
          Keep my stop
        </button>
        <button
          type="button"
          onClick={() => {
            updatePosition(req.id, req.patch, req.price, { confirmed: true });
            close();
          }}
          className="border-border hover:bg-foreground/5 h-9 rounded-lg border px-4 text-[13px] font-medium"
        >
          Yes, move it
        </button>
      </div>
    </dialog>
  );
}
