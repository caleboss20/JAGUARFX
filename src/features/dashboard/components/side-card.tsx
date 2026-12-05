/**
 * Buys vs sells: for the chosen period, what your buys and your sells each
 * made and lost, and one plain sentence on which side is working for you.
 * The full breakdown (by market, hour, setup...) is in Reports.
 */
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { sideSplit, type SideStats } from "../dashboard-stats";

const pnl = (n: number) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : "");
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatMoney(Math.abs(n));

export function SideCard({ trades }: { trades: ClosedTrade[] }) {
  const split = sideSplit(trades);
  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Buys vs sells</h2>
        <Link href="/reports" className="text-muted hover:text-foreground text-[12.5px]">
          More in Reports
        </Link>
      </div>
      {trades.length === 0 ? (
        <p className="text-muted mt-3 text-[13px]">
          No closed trades in this period yet. Once you have some, you&apos;ll see whether your buys
          or your sells make you more.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Side label="Buys" icon={ArrowUpRight} s={split.buy} />
            <Side label="Sells" icon={ArrowDownRight} s={split.sell} />
          </div>
          {split.verdict && (
            <p className="bg-foreground/[0.04] mt-3 rounded-lg px-3 py-2 text-[13px] leading-relaxed">
              {split.verdict}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Side({
  label,
  icon: Icon,
  s,
}: {
  label: string;
  icon: typeof ArrowUpRight;
  s: SideStats;
}) {
  return (
    <div className="border-border rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[14px] font-semibold">
          <Icon className="text-muted size-4" aria-hidden />
          {label}
        </p>
        <p className={cn("money text-[17px] font-semibold tabular-nums", pnl(s.net))}>
          {s.trades ? signed(s.net) : "-"}
        </p>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
        <div>
          <dt className="text-muted">Trades</dt>
          <dd className="mt-0.5 text-[13.5px] font-medium tabular-nums">
            {s.trades}
            {s.trades > 0 && (
              <span className="text-muted ml-1 text-[11.5px] font-normal">{s.wins} won</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Made</dt>
          <dd
            className={cn(
              "money mt-0.5 text-[13.5px] font-medium tabular-nums",
              s.won > 0 && "text-profit",
            )}
          >
            {s.won > 0 ? `+${formatMoney(s.won)}` : formatMoney(0)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Lost</dt>
          <dd
            className={cn(
              "money mt-0.5 text-[13.5px] font-medium tabular-nums",
              s.lost > 0 && "text-loss",
            )}
          >
            {s.lost > 0 ? `−${formatMoney(s.lost)}` : formatMoney(0)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
