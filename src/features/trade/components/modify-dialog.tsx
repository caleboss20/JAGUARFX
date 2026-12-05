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
  useDailyLimits,
  usePaperAccount,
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
  const limits = useDailyLimits();
  const balance = usePaperAccount().balance;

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
    "border-border bg-surface tabular mt-1 h-9 w-full rounded-md border px-3 text-[12px] outline-none focus:border-foreground/40";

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
          <h2 id="modify-title" className="text-[14px] font-semibold">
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

          <div className="mt-4 space-y-3 text-[10.5px] font-medium">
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
            {!isPending && (
              <Compare
                p={item as Position}
                sl={slN}
                tp={tpN}
                planUsd={
                  limits.maxRiskPercent < 100 ? (balance * limits.maxRiskPercent) / 100 : undefined
                }
              />
            )}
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
              className="border-border hover:bg-foreground/5 h-9 rounded-md border px-4 text-[12px] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              className="bg-foreground text-background h-9 rounded-md px-4 text-[12px] font-semibold hover:opacity-90"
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

/**
 * What the change does to the trade: risk, target profit and reward : risk,
 * when you opened it, now, and after this change. A stop past your entry
 * locks in profit instead of risking money (that's how trailing works).
 */
function Compare({
  p,
  sl,
  tp,
  planUsd,
}: {
  p: Position;
  sl?: number;
  tp?: number;
  planUsd?: number;
}) {
  const at = (stop: number | undefined, target: number | undefined) => {
    const atStop = stop !== undefined ? unrealizedPnl(p, stop) : undefined;
    const atTarget = target !== undefined ? unrealizedPnl(p, target) : undefined;
    const rr =
      atStop !== undefined && atStop < 0 && atTarget !== undefined && atTarget > 0
        ? atTarget / -atStop
        : undefined;
    return { atStop, atTarget, rr };
  };
  const cols = [
    { name: "When opened", ...at(p.initialStopLoss ?? p.stopLoss, p.takeProfit) },
    { name: "Now", ...at(p.stopLoss, p.takeProfit) },
    { name: "After this change", ...at(sl, tp) },
  ];
  const after = cols[2];
  const opened = cols[0];
  const risk = (v?: number) =>
    v === undefined ? "-" : v >= 0 ? `locks +${formatMoney(v)}` : formatMoney(-v);
  const over =
    planUsd !== undefined && after.atStop !== undefined && -after.atStop > planUsd + 0.005;
  const morethanOpened =
    after.atStop !== undefined &&
    opened.atStop !== undefined &&
    after.atStop < opened.atStop - 0.005;

  return (
    <div className="border-border rounded-lg border text-[11.5px] font-normal">
      <table className="w-full">
        <thead>
          <tr className="text-muted">
            <th className="px-3 pt-2 pb-1 text-left font-normal" />
            {cols.map((c) => (
              <th key={c.name} className="px-2 pt-2 pb-1 text-right font-normal">
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular">
          <tr>
            <td className="text-muted px-3 py-0.5">Risk at stop</td>
            {cols.map((c, i) => (
              <td
                key={c.name}
                className={`px-2 py-0.5 text-right ${i === 2 ? "font-semibold" : ""} ${i === 2 && over ? "text-loss" : ""}`}
              >
                {risk(c.atStop)}
              </td>
            ))}
          </tr>
          <tr>
            <td className="text-muted px-3 py-0.5">Profit at target</td>
            {cols.map((c, i) => (
              <td
                key={c.name}
                className={`px-2 py-0.5 text-right ${i === 2 ? "font-semibold" : ""}`}
              >
                {c.atTarget === undefined ? "-" : `+${formatMoney(Math.max(0, c.atTarget))}`}
              </td>
            ))}
          </tr>
          <tr>
            <td className="text-muted px-3 pt-0.5 pb-2">Reward : risk</td>
            {cols.map((c, i) => (
              <td
                key={c.name}
                className={`px-2 pt-0.5 pb-2 text-right ${i === 2 ? "font-semibold" : ""}`}
              >
                {c.rr !== undefined
                  ? `1 : ${c.rr.toFixed(2)}`
                  : c.atStop !== undefined && c.atStop >= 0
                    ? "No risk"
                    : "-"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      {(over || morethanOpened || (after.atStop !== undefined && after.atStop >= 0)) && (
        <p
          className={`border-border border-t px-3 py-2 leading-snug ${over ? "text-loss font-medium" : "text-muted"}`}
        >
          {over
            ? `Past your limit of ${formatMoney(planUsd!)} a trade. Move the stop closer, or close part of the trade first.`
            : after.atStop !== undefined && after.atStop >= 0
              ? "Your stop is past your entry: if price comes back, you still keep this profit."
              : `You'd risk ${formatMoney(-(after.atStop ?? 0) + (opened.atStop ?? 0))} more than when you opened this trade.`}
        </p>
      )}
    </div>
  );
}
