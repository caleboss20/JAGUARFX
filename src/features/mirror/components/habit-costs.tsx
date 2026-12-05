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
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import type { Candle } from "@/features/journal/trade-story";
import { formatMoney } from "@/lib/format";
import type { MirrorReview, MirrorTrade } from "../mirror";
import { leftAlone, leftAloneTotals, mistakesLedger, type LeftAlone } from "../mistakes";

const DAY = 86_400_000;
const BAR = 15 * 60_000;
const MAX_CHECKS = 15;
type Row = [number, string, string, string, string, string];

async function candlesAfter(t: MirrorTrade, now: number, signal: AbortSignal) {
  const end = Math.min(now, t.closedAt + 3 * DAY);
  const rows = await fetchKlines<Row>(
    klinesUrl(t.symbol, "15m", {
      limit: 300,
      startTime: Math.floor(t.closedAt / BAR) * BAR,
      endTime: end,
    }),
    signal,
  );
  // The candle the trade closed in may have touched a level BEFORE the close:
  // only its part after the close counts, which we can't see, so skip it.
  return rows
    .filter((r) => r[0] >= Math.floor(t.closedAt / BAR) * BAR + BAR)
    .map((r): Candle => ({ time: r[0], high: +r[2], low: +r[3] }));
}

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
    (async () => {
      const results: LeftAlone[] = [];
      let failed = 0;
      for (const t of checkable) {
        try {
          const r = leftAlone(t, await candlesAfter(t, now, ctl.signal));
          if (r) results.push(r);
        } catch {
          if (ctl.signal.aborted) return;
          failed++;
        }
      }
      if (!ctl.signal.aborted) setWhatIf({ key, results, failed });
    })();
    return () => ctl.abort();
    // `key` stands for `checkable`; `now` ticks every minute and must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!ledger.length && !checkable.length) return null;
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
                  <span className="text-foreground font-medium">{ledger[0].label}</span> is the
                  most expensive habit to fix first.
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
      </div>
    </section>
  );
}
