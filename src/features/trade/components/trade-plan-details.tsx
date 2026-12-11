"use client";
/**
 * Click an open trade: what you planned when you opened it, next to where it
 * stands now. Risk at your stop, profit at your target, reward : risk, the
 * plan you followed, and anything you changed since (a stop moved further,
 * a target moved). So mid-trade you can always find out what you signed up for.
 */
import { formatMoney, formatQuote } from "@/lib/format";
import { useCapture } from "@/features/journal/journal-store";
import { unrealizedPnl, type Position } from "../paper-engine";

const dateTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Risk at the stop (positive, or negative when the stop locks in profit), profit at target, R:R. */
export function levelsMath(
  p: Pick<Position, "side" | "entry" | "symbol">,
  size: number,
  stop: number,
  target: number | undefined,
) {
  const atStop = unrealizedPnl({ ...p, size }, stop);
  const atTarget = target !== undefined ? unrealizedPnl({ ...p, size }, target) : undefined;
  const rr = atStop < 0 && atTarget !== undefined && atTarget > 0 ? atTarget / -atStop : undefined;
  return { risk: -atStop, reward: atTarget, rr };
}

export function TradePlanDetails({ p, livePnl }: { p: Position; livePnl: number }) {
  const capture = useCapture(p.id);
  const size = p.startSize ?? p.size;
  const stop0 = p.initialStopLoss ?? p.stopLoss;
  const target0 = p.initialTakeProfit ?? p.takeProfit;
  const then = levelsMath(p, size, stop0, target0);
  const now = levelsMath(p, p.size, p.stopLoss, p.takeProfit);
  const balance = p.balanceAtOpen;
  const moved = p.stopMoves ?? [];
  const targetMoved = p.initialTakeProfit !== undefined && p.takeProfit !== p.initialTakeProfit;
  // How far along: today's P&L in R of the risk you planned.
  const progressR = then.risk > 0 ? livePnl / then.risk : undefined;

  // Parts already closed (take profit in parts, or closed by hand).
  const banked = (p.parts ?? []).flatMap((x) =>
    x.done ? [{ ...x.done, manual: !!x.manual }] : [],
  );
  const bankedTotal = banked.reduce((a, b) => a + b.pnl, 0);
  const cell = "px-3 py-1 text-right tabular-nums";
  const rows: { label: string; then: string; now: string; changed?: boolean }[] = [
    {
      label: "Stop loss",
      then: formatQuote(stop0),
      now: formatQuote(p.stopLoss),
      changed: p.stopLoss !== stop0,
    },
    {
      label: "Take profit",
      then: target0 !== undefined ? formatQuote(target0) : "None",
      now: p.takeProfit !== undefined ? formatQuote(p.takeProfit) : "None",
      changed: targetMoved,
    },
    {
      label: "Risk at stop",
      then:
        formatMoney(then.risk) + (balance ? ` (${((then.risk / balance) * 100).toFixed(1)}%)` : ""),
      now: now.risk > 0 ? formatMoney(now.risk) : `none, locks +${formatMoney(-now.risk)}`,
      changed: Math.abs(now.risk - then.risk) > 0.01 && p.size === size,
    },
    {
      label: "Profit at target",
      then: then.reward !== undefined ? `+${formatMoney(then.reward)}` : "-",
      now: now.reward !== undefined ? `+${formatMoney(now.reward)}` : "-",
    },
    {
      label: "Reward : risk",
      then: then.rr !== undefined ? `1 : ${then.rr.toFixed(2)}` : "-",
      now: now.rr !== undefined ? `1 : ${now.rr.toFixed(2)}` : now.risk <= 0 ? "No risk" : "-",
      changed: then.rr !== undefined && now.rr !== undefined && Math.abs(now.rr - then.rr) > 0.01,
    },
  ];

  return (
    <div className="bg-foreground/[0.025] border-border sticky left-0 grid w-[100cqw] gap-4 border-t px-4 py-3 text-[12px] whitespace-normal @2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div>
        <p className="font-semibold">
          What you planned{" "}
          <span className="text-muted font-normal">· opened {dateTime(p.openedAt)}</span>
        </p>
        <table className="mt-1.5 w-full max-w-md">
          <thead>
            <tr className="text-muted text-[11px]">
              <th className="py-1 text-left font-normal" />
              <th className="px-3 py-1 text-right font-normal">When you opened</th>
              <th className="px-3 py-1 text-right font-normal">Now</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="text-muted py-1 text-left">{r.label}</td>
                <td className={cell}>{r.then}</td>
                <td className={`${cell} ${r.changed ? "font-semibold" : ""}`}>{r.now}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {banked.length > 0 && (
          <div className="mt-2 max-w-md">
            <p className="font-semibold">Already banked</p>
            <ul className="mt-1 space-y-0.5">
              {banked.map((b, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-muted">
                    Part {i + 1}: {Math.round((b.size / size) * 100)}% at {formatQuote(b.price)}
                    {b.manual ? " (by hand)" : ""}
                  </span>
                  <span
                    className={`tabular font-semibold ${b.pnl >= 0 ? "text-profit" : "text-loss"}`}
                  >
                    {b.pnl >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(b.pnl))}
                  </span>
                </li>
              ))}
              {banked.length > 1 && (
                <li className="border-border flex justify-between gap-3 border-t pt-0.5">
                  <span className="text-muted">Total banked</span>
                  <span className="tabular font-semibold">
                    {bankedTotal >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(bankedTotal))}
                  </span>
                </li>
              )}
            </ul>
            <p className="text-muted mt-1 text-[11px]">
              Already in your balance. The rest ({Math.round((p.size / size) * 100)}%) is still open
              with the stop and target above.
            </p>
          </div>
        )}
      </div>
      <div className="space-y-2 leading-snug">
        {progressR !== undefined && then.rr !== undefined && (
          <div>
            <p>
              Now{" "}
              <b className={livePnl >= 0 ? "text-profit" : "text-loss"}>
                {livePnl >= 0 ? "+" : "−"}
                {formatMoney(Math.abs(livePnl))}
              </b>
              : {progressR >= 0 ? "+" : "−"}
              {Math.abs(progressR).toFixed(1)}R of the +{then.rr.toFixed(1)}R you planned.
            </p>
            <div className="bg-foreground/[0.08] mt-1 h-1.5 max-w-xs overflow-hidden rounded-full">
              <div
                className="bg-brand h-full rounded-full"
                style={{
                  width: `${Math.max(0, Math.min(100, (progressR / then.rr) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
        {p.wrongIf && (
          <p>
            You said you&apos;re wrong if: <b>{p.wrongIf}</b>
          </p>
        )}
        {capture?.plan && (
          <p>
            Plan: <b>{capture.plan.name}</b>, {capture.plan.ticked} of {capture.plan.total} boxes
            ticked when you entered.
          </p>
        )}
        {moved.length > 0 && (
          <p className="text-loss">
            Stop moved further {moved.length} time{moved.length === 1 ? "" : "s"}: +
            {formatMoney(moved.reduce((s, m) => s + m.extra, 0))} more at risk than planned.
          </p>
        )}
        {targetMoved && <p className="text-muted">Take profit moved since you opened.</p>}
        {p.initialTakeProfit === undefined && p.takeProfit !== undefined && (
          <p className="text-muted">
            This trade opened before Jaguar kept the first take profit, so it shows the one set now.
          </p>
        )}
      </div>
    </div>
  );
}
