"use client";
/**
 * "Modify" for an open position (stop loss / take profit) or a pending order
 * (order price / stop loss / take profit), like MT4/MT5, cTrader and TradingView.
 *
 * An open position's ENTRY can't change: it has already filled. Before saving,
 * the trader sees what they'd lose at the new stop and make at the new target.
 * Rules are checked by the engine (updatePosition / updatePendingOrder) and
 * shown inline if something's wrong.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatMoney, formatQuote, priceDecimals } from "@/lib/format";
import { getLiveTick } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import {
  markPnl,
  unrealizedPnl,
  updatePendingOrder,
  updatePosition,
  type PendingOrder,
  type Position,
} from "../paper-engine";

type Target = { kind: "position"; item: Position } | { kind: "pending"; item: PendingOrder };

const toField = (n: number | undefined) => (n === undefined ? "" : n.toFixed(priceDecimals(n)));
const parse = (v: string) => (v.trim() === "" || !(Number(v) > 0) ? undefined : Number(v));

export function ModifyDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = target.item;
  const isPending = target.kind === "pending";
  const [price, setPrice] = useState(isPending ? toField((item as PendingOrder).price) : "");
  const [sl, setSl] = useState(toField(item.stopLoss));
  const [tp, setTp] = useState(toField(item.takeProfit));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const entry = isPending ? parse(price) : (item as Position).entry;
  const slN = parse(sl);
  const tpN = parse(tp);
  const lossAtSl = entry && slN ? unrealizedPnl({ ...item, entry }, slN) : undefined;
  const winAtTp = entry && tpN ? unrealizedPnl({ ...item, entry }, tpN) : undefined;
  const live = getLiveTick(item.symbol)?.price;

  function save() {
    if (slN === undefined) return setError("Every Jaguar trade needs a stop loss.");
    const err = isPending
      ? updatePendingOrder(item.id, { price: parse(price) ?? 0, stopLoss: slN, takeProfit: tpN })
      : updatePosition(
          item.id,
          { stopLoss: slN, takeProfit: tpN },
          live ?? (item as Position).entry,
        );
    if (err) return setError(err);
    close();
  }
  function close() {
    ref.current?.close();
    onClose();
  }

  const label = `${marketInfo(item.symbol)?.displayName ?? item.symbol} ${item.side === "buy" ? "long" : "short"}`;
  const field =
    "border-border bg-surface tabular mt-1 h-9 w-full rounded-md border px-3 text-[12.5px] outline-none focus:border-foreground/40";

  return (
    // Portal to <body>: inside the table cell it inherited right-aligned, no-wrap text.
    createPortal(
      <dialog
        ref={ref}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-labelledby="modify-title"
        className="bg-surface text-foreground border-border tabular m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border p-0 text-left whitespace-normal shadow-2xl backdrop:bg-black/40"
      >
        <div className="p-5">
          <h2 id="modify-title" className="text-[15px] font-semibold">
            Modify {isPending ? `${(item as PendingOrder).type} order` : "position"}
          </h2>
          <p className="text-muted mt-1 text-[12px]">
            {label} · {item.size} {marketInfo(item.symbol)?.displayName.split("/")[0]}
            {!isPending && (
              <>
                {" "}
                · entry {formatQuote((item as Position).entry)} (can&apos;t change: already filled)
                {live !== undefined && <> · now {formatQuote(live)}</>}
              </>
            )}
          </p>

          <div className="mt-4 space-y-3 text-[11px] font-medium">
            {isPending && (
              <label className="text-muted block">
                Order price
                <input
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  inputMode="decimal"
                  className={field}
                />
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="text-loss block">
                Stop loss
                <input
                  value={sl}
                  onChange={(e) => setSl(e.target.value)}
                  inputMode="decimal"
                  className={field}
                />
                {lossAtSl !== undefined && (
                  <span className="text-muted tabular mt-1 block font-normal">
                    At stop: {lossAtSl >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(lossAtSl))}
                  </span>
                )}
              </label>
              <label className="text-profit block">
                Take profit (optional)
                <input
                  value={tp}
                  onChange={(e) => setTp(e.target.value)}
                  inputMode="decimal"
                  placeholder="None"
                  className={field}
                />
                {winAtTp !== undefined && (
                  <span className="text-muted tabular mt-1 block font-normal">
                    At target: +{formatMoney(Math.abs(winAtTp))}
                  </span>
                )}
              </label>
            </div>
            {!isPending && live !== undefined && (
              <p className="text-muted font-normal">
                Open P&L now: {formatMoney(markPnl(item as Position, live))}
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="bg-loss/10 text-loss mt-3 rounded-md px-3 py-2 text-[12px]">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              className="border-border hover:bg-foreground/5 h-9 rounded-md border px-4 text-[12.5px] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              className="bg-foreground text-background h-9 rounded-md px-4 text-[12.5px] font-semibold hover:opacity-90"
            >
              Save changes
            </button>
          </div>
        </div>
      </dialog>,
      document.body,
    )
  );
}
