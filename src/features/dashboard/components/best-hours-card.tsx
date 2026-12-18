/**
 * Your best and worst hours, on the Dashboard: the hour of the day you opened
 * the trades that made you the most, and the one that cost you the most.
 *
 * The same numbers as Mirror's "Your hours" (hourStats and bestWorst from
 * mirror/hours.ts, all closed trades on this account, your own time), so the
 * two always agree. The full 24-hour strip is in Mirror. A finding to look
 * at, never a rule: it says nothing until there are enough trades.
 */
import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bestWorst, hourRange, hourStats, partOfDay, type HourStat } from "@/features/mirror/hours";

type T = Parameters<typeof hourStats>[0][number];

const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatMoney(Math.abs(n));

export function BestHoursCard({ trades }: { trades: T[] }) {
  const bw = bestWorst(hourStats(trades));
  return (
    <section className="border-border bg-surface flex flex-col rounded-2xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Your best hours</h2>
        <Link href="/mirror#your-hours" className="text-muted hover:text-foreground text-[12.5px]">
          All 24 in Mirror
        </Link>
      </div>
      <p className="text-muted mt-0.5 text-[12px]">
        By the hour you opened the trade, your time. All trades on this account.
      </p>
      {bw ? (
        <div className="mt-4 space-y-2.5">
          {bw.best[0] && <HourRow label="Best" s={bw.best[0]} />}
          {bw.worst[0] && <HourRow label="Worst" s={bw.worst[0]} />}
          {bw.best[0] && (
            <p className="text-muted pt-1 text-[12.5px] leading-5">
              Worth knowing when you plan your day: you could save your best setups for the{" "}
              {partOfDay(bw.best[0].hour)} ({hourRange(bw.best[0].hour)})
              {bw.worst[0]
                ? `, and take more care around ${hourRange(bw.worst[0].hour)} ${partOfDay(bw.worst[0].hour) === "night" ? "at night" : `in the ${partOfDay(bw.worst[0].hour)}`}`
                : ""}
              .
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted mt-3 text-[13px] leading-5">
          Needs at least 3 closed trades in two different hours to say which hours suit you. Keep
          trading and this fills in on its own.
        </p>
      )}
    </section>
  );
}

function HourRow({ label, s }: { label: string; s: HourStat }) {
  return (
    <div className="border-border flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-muted text-[11.5px] font-medium">{label}</p>
        <p className="tabular text-[15px] font-semibold">
          {hourRange(s.hour)}{" "}
          <span className="text-muted text-[12.5px] font-normal">· {partOfDay(s.hour)}</span>
        </p>
      </div>
      <div className="text-right">
        <p
          className={cn(
            "money tabular text-[15px] font-semibold",
            s.pnl > 0 ? "text-profit" : s.pnl < 0 ? "text-loss" : "",
          )}
        >
          {signed(s.pnl)}
        </p>
        <p className="tabular text-muted text-[12px]">
          {s.wins} of {s.trades} won
        </p>
      </div>
    </div>
  );
}
