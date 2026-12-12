"use client";
/**
 * Mirror: "What your habits cost (last 30 days)".
 *
 *   Left: dollars lost per mistake (your journal tags, plus the stop moves
 *         and revenge trades Jaguar sees by itself).
 *   Right: "What if you'd left it alone?" For trades you closed by hand,
 *         did price go on to your target or your stop? Uses real candles
 *         for up to 3 days after you closed.
 */
import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import type { MirrorReview, MirrorTrade } from "../mirror";
import { leftAloneMany, targetMovesMany } from "../left-alone-client";
import { targetWasMoved } from "@/features/journal/trade-story";
import {
  leftAloneTotals,
  mistakesLedger,
  targetMoveTotals,
  type LeftAlone,
  type TargetMoveResult,
} from "../mistakes";

const DAY = 86_400_000;
const MAX_CHECKS = 15;

export function HabitCosts({
  trades,
  reviews,
  now,
}: {
  trades: MirrorTrade[];
  reviews: Record<string, MirrorReview>;
  now: number;
}) {
  const month = useMemo(() => trades.filter((t) => t.closedAt > now - 30 * DAY), [trades, now]);
  const ledger = useMemo(() => mistakesLedger(month, reviews), [month, reviews]);
  const lost = month.filter((t) => t.pnl < 0).reduce((s, t) => s - t.pnl, 0);

  const checkable = useMemo(
    () =>
      month
        .filter((t) => t.reason === "manual" && t.takeProfit !== undefined)
        .sort((a, b) => b.closedAt - a.closedAt)
        .slice(0, MAX_CHECKS),
    [month],
  );
  const key = checkable.map((t) => t.id).join(",");
  const [whatIf, setWhatIf] = useState<{ key: string; results: LeftAlone[]; failed: number }>();

  useEffect(() => {
    if (!checkable.length) return;
    const ctl = new AbortController();
    void leftAloneMany(checkable, now, ctl.signal).then(({ results, failed }) => {
      if (!ctl.signal.aborted) setWhatIf({ key, results, failed });
    });
    return () => ctl.abort();
    // `key` stands for `checkable`; `now` ticks every minute and must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Trades where you moved your target further (or removed it).
  const movedTargets = useMemo(
    () =>
      month
        .filter(targetWasMoved)
        .sort((a, b) => b.closedAt - a.closedAt)
        .slice(0, MAX_CHECKS),
    [month],
  );
  const movedKey = movedTargets.map((t) => t.id).join(",");
  const [moves, setMoves] = useState<{ key: string; results: TargetMoveResult[] }>();
  useEffect(() => {
    if (!movedTargets.length) return;
    const ctl = new AbortController();
    void targetMovesMany(movedTargets, ctl.signal).then(({ results }) => {
      if (!ctl.signal.aborted) setMoves({ key: movedKey, results });
    });
    return () => ctl.abort();
    // `movedKey` stands for `movedTargets`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movedKey]);
  const moveTotals = moves?.key === movedKey ? targetMoveTotals(moves.results) : null;

  if (!ledger.length && !checkable.length && !movedTargets.length) return null;
  const totals = whatIf?.key === key ? leftAloneTotals(whatIf.results) : null;
  const top = ledger[0]?.cost ?? 0;

  return (
    <section className="mt-8">
      <h2 className="text-[17px] font-semibold tracking-tight">
        What your habits cost (last 30 days)
      </h2>
      <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
        Money, not feelings. Tag mistakes when you review a trade in the Journal and this gets
        sharper.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <article className="border-border bg-surface rounded-xl border p-4">
          <h3 className="text-[14px] font-semibold">Mistakes, in dollars</h3>
          {ledger.length ? (
            <>
              <ul className="mt-3 space-y-2.5">
                {ledger.slice(0, 6).map((r) => (
                  <li key={r.label}>
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span>
                        {r.label}{" "}
                        <span className="text-muted text-[12px]">
                          ({r.trades} trade{r.trades === 1 ? "" : "s"})
                        </span>
                      </span>
                      <span className="text-loss font-semibold tabular-nums">
                        −{formatMoney(r.cost)}
                      </span>
                    </div>
                    <div className="bg-foreground/[0.06] mt-1 h-1.5 overflow-hidden rounded-full">
                      <div
                        className="bg-loss/70 h-full rounded-full"
                        style={{ width: `${Math.max(4, (r.cost / top) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              {lost > 0 && (
                <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
                  You lost {formatMoney(lost)} on losing trades this month.{" "}
                  <span className="text-foreground font-medium">{ledger[0].label}</span> is the most
                  expensive habit to fix first.
                </p>
              )}
            </>
          ) : (
            <p className="text-muted mt-2 text-[13px] leading-relaxed">
              No mistakes tagged on a losing trade this month. When you review a loss in the
              Journal, pick what went wrong and its cost shows here.
            </p>
          )}
        </article>

        <article className="border-border bg-surface rounded-xl border p-4">
          <h3 className="text-[14px] font-semibold">What if you&apos;d left it alone?</h3>
          <p className="text-muted mt-0.5 text-[12.5px]">
            Trades you closed by hand, and where the price went next: your target or your stop.
          </p>
          {!checkable.length ? (
            <p className="text-muted mt-3 text-[13px] leading-relaxed">
              No hand-closed trades with a target this month. Every trade you let your stop or
              target close is one you left alone.
            </p>
          ) : !totals ? (
            <p className="text-muted mt-3 text-[13px]">
              Checking the prices after {checkable.length} trade
              {checkable.length === 1 ? "" : "s"}...
            </p>
          ) : totals.decided === 0 ? (
            <p className="text-muted mt-3 text-[13px] leading-relaxed">
              {whatIf && whatIf.failed === checkable.length
                ? "Couldn't load the prices just now. Try again later."
                : "In the 3 days after you closed, the price reached neither your target nor your stop. Too early to say."}
            </p>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="bg-foreground/[0.04] rounded-lg p-3">
                  <p className="text-muted text-[11.5px]">Closing early cost you</p>
                  <p className="text-loss mt-0.5 text-[18px] font-semibold tabular-nums">
                    {totals.cost > 0 ? `−${formatMoney(totals.cost)}` : formatMoney(0)}
                  </p>
                  <p className="text-muted text-[11.5px]">
                    {totals.toTarget} went on to your target
                  </p>
                </div>
                <div className="bg-foreground/[0.04] rounded-lg p-3">
                  <p className="text-muted text-[11.5px]">Closing early saved you</p>
                  <p className="text-profit mt-0.5 text-[18px] font-semibold tabular-nums">
                    {totals.saved > 0 ? `+${formatMoney(totals.saved)}` : formatMoney(0)}
                  </p>
                  <p className="text-muted text-[11.5px]">{totals.toStop} went on to your stop</p>
                </div>
              </div>
              <p className="text-muted mt-3 text-[12.5px] leading-relaxed">
                {totals.cost > totals.saved
                  ? `Your plan was better than your hands: leaving trades alone would have made you ${formatMoney(totals.cost - totals.saved)} more.`
                  : totals.saved > totals.cost
                    ? `Your early exits paid off by ${formatMoney(totals.saved - totals.cost)}. Worth asking why: maybe your targets are too far.`
                    : "Your early exits broke even against your plan."}{" "}
                Based on {totals.decided} trade{totals.decided === 1 ? "" : "s"} where the price
                reached one or the other within 3 days.
              </p>
            </>
          )}
        </article>

        {movedTargets.length > 0 && (
          <article className="border-border bg-surface rounded-xl border p-4 md:col-span-2">
            <h3 className="text-[14px] font-semibold">Moving your target</h3>
            <p className="text-muted mt-0.5 text-[12.5px]">
              Trades where you pushed your take profit further, or removed it, while the trade was
              open.
            </p>
            {!moveTotals ? (
              <p className="text-muted mt-3 text-[13px]">
                Checking the prices during {movedTargets.length} trade
                {movedTargets.length === 1 ? "" : "s"}...
              </p>
            ) : (
              <>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <div className="bg-foreground/[0.04] rounded-lg p-3">
                    <p className="text-muted text-[11.5px]">Times you moved it</p>
                    <p className="mt-0.5 text-[18px] font-semibold tabular-nums">
                      {moveTotals.moved}
                    </p>
                    <p className="text-muted text-[11.5px]">
                      price had reached your first target in {moveTotals.reached}
                    </p>
                  </div>
                  <div className="bg-foreground/[0.04] rounded-lg p-3">
                    <p className="text-muted text-[11.5px]">Moving it cost you</p>
                    <p className="text-loss mt-0.5 text-[18px] font-semibold tabular-nums">
                      {moveTotals.cost > 0 ? `−${formatMoney(moveTotals.cost)}` : formatMoney(0)}
                    </p>
                    <p className="text-muted text-[11.5px]">your plan would have paid more</p>
                  </div>
                  <div className="bg-foreground/[0.04] rounded-lg p-3">
                    <p className="text-muted text-[11.5px]">Moving it paid you</p>
                    <p className="text-profit mt-0.5 text-[18px] font-semibold tabular-nums">
                      {moveTotals.paid > 0 ? `+${formatMoney(moveTotals.paid)}` : formatMoney(0)}
                    </p>
                    <p className="text-muted text-[11.5px]">the new target paid more</p>
                  </div>
                </div>
                <p className="mt-3 text-[12.5px] leading-relaxed">
                  {moveTotals.cost > moveTotals.paid
                    ? `The truth: moving your target has cost you ${formatMoney(moveTotals.cost - moveTotals.paid)} more than it made. Your first target was the better plan. Take it, or close most of the trade there and let only a small part run.`
                    : moveTotals.paid > moveTotals.cost
                      ? `Moving your target has paid ${formatMoney(moveTotals.paid - moveTotals.cost)} more than it cost so far. That may mean your first targets are too close. Set them further before entering, instead of moving them during the trade.`
                      : moveTotals.reached === 0
                        ? "Price never reached your first target on these trades, so moving it cost nothing you could have banked."
                        : "Moving your target has broken even so far."}
                </p>
              </>
            )}
          </article>
        )}
      </div>
    </section>
  );
}
