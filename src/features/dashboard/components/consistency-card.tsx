/**
 * The consistency score on the Dashboard (consistency.ts): one number for how
 * steady you trade, and the two things behind it in plain words. A finding
 * to look at, never a rule.
 */
import type { ClosedTrade } from "@/features/trade/paper-engine";
import {
  CONSISTENCY_MIN_DAYS,
  CONSISTENCY_MIN_TRADES,
  CONSISTENCY_WINDOW,
  consistencyScore,
} from "../consistency";

const pct = (n: number) => `${n < 1 ? n.toFixed(2) : n.toFixed(1)}%`;
const dayText = (key: string) =>
  new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function ConsistencyCard({
  trades,
  startingBalance,
}: {
  trades: readonly ClosedTrade[];
  startingBalance: number;
}) {
  const c = consistencyScore(trades, startingBalance);
  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Consistency</h2>
        {c && (
          <span className="tabular text-[22px] leading-none font-semibold">
            {c.score}
            <span className="text-muted text-[13px] font-normal"> / 100</span>
          </span>
        )}
      </div>
      <p className="text-muted mt-0.5 text-[12px]">
        How steady your trading is, the way prop firms judge it. Your last{" "}
        {c ? c.trades : CONSISTENCY_WINDOW} trades on this account.
      </p>
      {c ? (
        <div className="mt-3 space-y-2 text-[13px] leading-5">
          <p>
            <span className="font-medium">Steady size </span>
            <span className="text-muted tabular">{c.size.points}/50. </span>
            <span className="text-muted">
              {c.size.typicalHigh > 0
                ? `Most trades risked ${pct(c.size.typicalLow)} to ${pct(c.size.typicalHigh)} of the balance.`
                : "Set a stop loss on each trade to measure your size."}
              {c.size.noStop > 0 &&
                ` ${c.size.noStop} had no stop loss, so their risk had no limit.`}
            </span>
          </p>
          <p>
            <span className="font-medium">No lucky day </span>
            {c.day ? (
              <>
                <span className="text-muted tabular">{c.day.points}/50. </span>
                <span className="text-muted">
                  Your best day ({dayText(c.day.bestDay)}) made{" "}
                  <span className="text-foreground tabular">
                    {Math.round(c.day.bestDayShare * 100)}%
                  </span>{" "}
                  of the profit. Some prop firms pay out only at 50% or less.
                </span>
              </>
            ) : (
              <span className="text-muted">
                counts once these trades are in profit; until then the score is steady size alone.
              </span>
            )}
          </p>
        </div>
      ) : (
        <p className="text-muted mt-3 text-[13px] leading-5">
          Needs {CONSISTENCY_MIN_TRADES} closed trades over at least {CONSISTENCY_MIN_DAYS} days.
          Keep trading and this fills in on its own.
        </p>
      )}
    </section>
  );
}
