"use client";
/**
 * Dashboard card "Your hunt this week": what Hunt spotted, what you took,
 * the wins you missed and the losses you skipped, and the setup you miss most.
 */
import { useNow } from "@/features/plan/use-now";
import { ArrowRight, Eye } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useHunt } from "../hunt-store";

const WEEK = 7 * 86_400_000;

export function HuntCard() {
  const { setups, matches } = useHunt();
  const now = useNow();
  const week = matches.filter((m) => now - m.firedAt < WEEK);
  // Setups to avoid aren't prey: their warnings don't count as missed wins.
  const avoid = new Set(setups.filter((s) => s.avoid).map((s) => s.id));
  const notTaken = week.filter((m) => m.status !== "taken" && !avoid.has(m.setupId));
  const wins = notTaken.filter((m) => m.outcome === "win");
  const skips = notTaken.filter((m) => m.outcome === "loss");
  const winR = wins.reduce((a, m) => a + (m.r ?? 0), 0);
  // The setup whose wins you miss most often
  const counts = new Map<string, number>();
  for (const m of wins) counts.set(m.setupId, (counts.get(m.setupId) ?? 0) + 1);
  const topId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const top = setups.find((s) => s.id === topId);

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-center gap-2">
        <span className="bg-brand grid size-7 place-items-center rounded-full text-white">
          <Eye className="size-3.5" />
        </span>
        <h2 className="font-semibold">Your hunt this week</h2>
        <Link
          href="/hunt"
          className="text-brand-ink ml-auto flex items-center gap-1 text-sm font-medium"
        >
          Open Hunt <ArrowRight className="size-4" />
        </Link>
      </div>
      {setups.length === 0 ? (
        <p className="text-muted mt-3 text-sm">
          Hunt isn&apos;t watching anything yet. On the Trade chart, right-click the candle where
          your setup happened and pick <b className="text-foreground">Remember this setup</b>. Hunt
          tells you when it happens again.
        </p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Num label="Setups spotted" value={String(week.length)} />
            <Num label="You hunted" value={String(week.length - notTaken.length)} />
            <Num
              label="Missed wins"
              value={wins.length ? `${wins.length} (+${winR.toFixed(1)}R)` : "0"}
              profit={wins.length > 0}
            />
            <Num label="Good skips" value={String(skips.length)} />
          </dl>
          <p className="text-muted mt-3 text-sm">
            {top ? (
              <>
                You miss this one most: <b className="text-foreground">{top.name}</b>. Next time it
                shows up, look closely.
              </>
            ) : (
              <>
                Watching {setups.length} setup{setups.length === 1 ? "" : "s"} while Jaguar is open.
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}

function Num({ label, value, profit }: { label: string; value: string; profit?: boolean }) {
  return (
    <div>
      <dt className="text-muted text-xs">{label}</dt>
      <dd
        className={cn(
          "tabular mt-0.5 text-xl font-semibold tracking-tight",
          profit && "text-profit",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
