"use client";
/**
 * Dashboard card "Your challenges": each live try with how close it is to
 * the target and how much room is left before a loss limit, the fees not
 * paid on tries that failed here, or (with none yet) a way to start one.
 */
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import { switchAccount } from "@/features/trade/paper-engine";
import { cn } from "@/lib/utils";
import { feeText, money } from "../rules";
import { useAllChallenges, type ChallengeView } from "../use-challenge";

const short = (n: number) => (n >= 1000 ? `$${n / 1000}K` : `$${n}`);
const cents = (n: number) => money(Math.round(n * 100) / 100);

export function ChallengesCard() {
  const all = useAllChallenges();
  const live = all.filter((v) => v.status === "active" || v.status === "funded").slice(0, 3);
  const failed = all.filter((v) => v.status === "failed");
  const lost = failed.map((v) => feeText(v.preset, v.state.startingBalance));

  return (
    <section className="border-border bg-surface rounded-2xl border p-5">
      <div className="flex items-center gap-2">
        <span className="bg-brand grid size-7 place-items-center rounded-full text-white">
          <Trophy className="size-3.5" />
        </span>
        <h2 className="font-semibold">Your challenges</h2>
        <Link
          href="/challenges"
          className="text-brand-ink ml-auto flex items-center gap-1 text-sm font-medium"
        >
          Open Challenges <ArrowRight className="size-4" />
        </Link>
      </div>

      {live.length === 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <p className="text-muted min-w-0 flex-1 text-[14px] leading-6">
            {all.length === 0
              ? "Practise an Equity Edge or FTMO challenge with the firm's exact rules and fees (counted, never charged)."
              : "No challenge running right now. Start a new try whenever you're ready."}
          </p>
          <Link
            href="/challenges"
            className="bg-brand text-brand-foreground flex h-10 items-center gap-2 rounded-lg px-4 text-[13.5px] font-semibold"
          >
            Start a challenge
          </Link>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {live.map((v) => (
            <Try key={v.info.id} v={v} />
          ))}
        </div>
      )}

      {failed.length > 0 && (
        <p className="text-muted mt-4 text-[13px]">
          {failed.length} {failed.length === 1 ? "try" : "tries"} failed: {lost.join(" + ")} in
          fees, counted like at the firm.
        </p>
      )}
    </section>
  );
}

function Try({ v }: { v: ChallengeView }) {
  const target = v.check.goals.find((g) => g.id === "target");
  const daily = v.check.goals.find((g) => g.id === "daily");
  const max = v.check.goals.find((g) => g.id === "max");
  const tight = Math.min(v.check.dailyLeft, v.check.maxLeft);
  const limit = Math.min(daily?.limit ?? Infinity, max?.limit ?? Infinity);
  const roomPct = limit > 0 && Number.isFinite(limit) ? (tight / limit) * 100 : 100;
  return (
    <Link
      href="/trade"
      onClick={() => switchAccount(v.info.id, { quiet: true })}
      className="border-border hover:border-foreground/25 block rounded-xl border p-4 transition-colors"
    >
      <p className="truncate text-[14.5px] font-semibold">
        {v.preset.firmName} {v.preset.name} · {short(v.state.startingBalance)}
      </p>
      <p className="text-muted mt-0.5 text-[12.5px]">
        {v.c.phase === 0 ? "Funded" : `Phase ${v.c.phase} of ${v.preset.steps}`} · Try {v.c.tryNo}
      </p>
      <p className="tabular mt-3 text-[22px] leading-none font-semibold tracking-tight">
        {cents(v.equity)}
      </p>
      {target && (
        <Bar
          label="Target"
          text={`${cents(Math.max(0, target.used))} of ${money(target.limit)}`}
          pct={(Math.max(0, target.used) / target.limit) * 100}
          tone="profit"
        />
      )}
      <Bar
        label="Room before a limit"
        text={cents(tight)}
        pct={roomPct}
        tone={roomPct < 30 ? "loss" : "neutral"}
      />
    </Link>
  );
}

function Bar({
  label,
  text,
  pct,
  tone,
}: {
  label: string;
  text: string;
  pct: number;
  tone: "profit" | "loss" | "neutral";
}) {
  return (
    <div className="mt-3">
      <p className="flex justify-between gap-2 text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="tabular font-medium">{text}</span>
      </p>
      <div className="bg-surface-raised mt-1 h-1.5 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full",
            tone === "profit" ? "bg-profit" : tone === "loss" ? "bg-loss" : "bg-foreground/40",
          )}
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}
