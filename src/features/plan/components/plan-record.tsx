"use client";
/**
 * "This plan's record": how the trades you took with this plan active have
 * done, and how often you ticked every box first (your plan score). The link
 * comes from the journal, which notes the active plan on every trade.
 */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { InfoTip } from "@/components/ui/info-tip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCaptures } from "@/features/journal/journal-store";
import { usePaperAccount } from "@/features/trade/paper-engine";

export function PlanRecord({ planId }: { planId: string }) {
  const { closed } = usePaperAccount();
  const captures = useCaptures();
  const trades = closed.filter((t) => captures[t.id]?.plan?.id === planId);
  const wins = trades.filter((t) => t.pnl > 0).length;
  const net = trades.reduce((sum, t) => sum + t.pnl, 0);
  const followed = trades.filter((t) => {
    const p = captures[t.id]?.plan;
    return p !== undefined && p.ticked >= p.total;
  });
  const followedNet = followed.reduce((sum, t) => sum + t.pnl, 0);
  const score = trades.length ? Math.round((followed.length / trades.length) * 100) : 0;

  return (
    <section className="border-border bg-surface rounded-xl border p-4">
      <h2 className="text-[14px] font-semibold">This plan&apos;s record</h2>
      {trades.length === 0 ? (
        <p className="text-muted mt-1 text-[12px]">
          No trades with this plan yet. Make it active and trade: every trade is counted here.
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Trades" value={String(trades.length)} />
            <Stat label="Win rate" value={`${Math.round((wins / trades.length) * 100)}%`} />
            <Stat
              label="Net result"
              value={`${net >= 0 ? "+" : "−"}${formatMoney(Math.abs(net))}`}
              tone={net}
            />
            <Stat
              label={
                <>
                  Plan score
                  <InfoTip title="Plan score" align="right" className="ml-1">
                    How often you ticked every box on your checklist before entering. The higher it
                    is, the more your results come from your plan, not luck.
                  </InfoTip>
                </>
              }
              value={`${score}%`}
            />
          </div>
          {followed.length > 0 && followed.length < trades.length && (
            <p className="bg-foreground/[0.04] mt-3 rounded-md px-2.5 py-2 text-[12px]">
              When you ticked every box:{" "}
              <b className={cn(followedNet >= 0 ? "text-profit" : "text-loss")}>
                {followedNet >= 0 ? "+" : "−"}
                {formatMoney(Math.abs(followedNet))}
              </b>{" "}
              over {followed.length} trade{followed.length > 1 ? "s" : ""}.
            </p>
          )}
          <Link
            href="/journal"
            className="text-brand-ink group mt-3 inline-flex items-center gap-1 text-[12px] font-semibold hover:underline"
          >
            See them in the journal{" "}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: React.ReactNode; value: string; tone?: number }) {
  return (
    <div>
      <p className="text-muted flex items-center text-[11px]">{label}</p>
      <p
        className={cn(
          "tabular text-[15px] font-semibold",
          tone !== undefined && (tone >= 0 ? "text-profit" : "text-loss"),
        )}
      >
        {value}
      </p>
    </div>
  );
}
