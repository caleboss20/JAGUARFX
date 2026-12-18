"use client";
/**
 * The challenge panel on the Trade screen: the firm's goals, live, in
 * Jaguar's own style. Same words and numbers the firm uses (Profit target,
 * Minimum trading days, Max daily loss, Max loss), each with In progress /
 * Passed / Failed, plus the reset clock. Nothing extra: no warnings the real
 * firm wouldn't give. The one addition is your own safety stop, which you set
 * yourself (dashed, so it never reads as one of the firm's rules).
 */
import Link from "next/link";
import { Check, Clock, FileText, Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { openNextPhase } from "@/features/trade/paper-engine";
import { money, nextReset, type ChallengePreset, type Goal } from "../rules";
import { useActiveChallenge, useSecond, type ChallengeView } from "../use-challenge";
import { SafetyStopTile } from "./safety-stop-card";

export function ChallengeStrip() {
  const v = useActiveChallenge();
  if (!v) return null;
  return (
    <div className="border-border bg-surface flex shrink-0 items-stretch gap-1 overflow-x-auto border-b px-2 py-1.5">
      <div className="flex min-w-[150px] shrink-0 flex-col justify-center px-2">
        <span className="text-muted text-[10.5px] font-medium tracking-wide uppercase">
          {v.preset.firmName} ·{" "}
          {v.c.phase === 0 ? "Funded" : `Phase ${v.c.phase} of ${v.preset.steps}`}
        </span>
        <span className="truncate text-[12.5px] font-semibold">
          {v.preset.name} · {money(v.state.startingBalance)}
        </span>
      </div>
      {v.status === "failed" ? (
        <FailedRow v={v} />
      ) : v.status === "passed" ? (
        <PassedRow v={v} />
      ) : (
        <>
          {v.check.goals.map((g) => (
            <GoalCard key={g.id} g={g} />
          ))}
          <SafetyStopTile v={v} />
          <ResetClock preset={v.preset} />
        </>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">
        <Link
          href={`/challenges/${v.info.id}#rules`}
          className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-8 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium"
        >
          <FileText className="size-3.5" /> Rules
        </Link>
        <Link
          href={`/challenges/${v.info.id}`}
          className="border-border hover:bg-foreground/5 flex h-8 items-center rounded-md border px-2.5 text-[12px] font-medium"
        >
          Challenge status
        </Link>
      </div>
    </div>
  );
}

/** Short names for the narrow cards (the full name is in the tooltip). */
const SHORT: Record<Goal["id"], string> = {
  target: "Profit target",
  days: "Trading days",
  daily: "Daily loss",
  max: "Max loss",
  consistency: "Best day",
};

function GoalCard({ g }: { g: Goal }) {
  const share = g.limit > 0 ? Math.min(1, g.used / g.limit) : 0;
  const isLoss = g.id === "daily" || g.id === "max";
  const value =
    g.id === "days"
      ? `${g.used} / ${g.limit} days`
      : g.id === "consistency"
        ? `${g.used}% (max ${g.limit}%)`
        : isLoss
          ? `${money(Math.max(0, g.limit - g.used))} left`
          : `${money(Math.round(g.used * 100) / 100)} / ${money(g.limit)}`;
  return (
    <div
      title={`${g.label}: ${value}`}
      className="border-border flex max-w-[190px] min-w-[120px] flex-1 flex-col justify-center gap-1 rounded-md border px-2.5 py-1"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium">{SHORT[g.id]}</span>
        {g.status !== "in-progress" && <StatusTag status={g.status} />}
      </div>
      <div className="flex items-center gap-2">
        <div className="bg-surface-raised h-1 flex-1 overflow-hidden rounded-full">
          <div
            className={cn(
              "h-full rounded-full transition-[width]",
              isLoss ? "bg-loss" : g.id === "target" ? "bg-profit" : "bg-foreground/50",
            )}
            style={{ width: `${share * 100}%` }}
          />
        </div>
        <span className="tabular text-muted text-[10.5px] whitespace-nowrap">{value}</span>
      </div>
    </div>
  );
}

export function StatusTag({ status }: { status: Goal["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-px text-[10px] font-semibold",
        status === "failed"
          ? "bg-loss/15 text-loss"
          : status === "passed"
            ? "bg-foreground/10 text-foreground"
            : "bg-surface-raised text-muted",
      )}
    >
      {status === "passed" && <Check className="size-3" />}
      {status === "failed" && <X className="size-3" />}
      {status === "failed" ? "Failed" : status === "passed" ? "Passed" : "In progress"}
    </span>
  );
}

function ResetClock({ preset }: { preset: ChallengePreset }) {
  const now = useSecond();
  if (!now) return null;
  const left = Math.max(0, nextReset(now, preset) - now);
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div
      className="flex shrink-0 flex-col justify-center px-2"
      title="The firm's trading day ends at 22:00 London time. Max daily loss starts again from your balance or equity then, whichever is higher."
    >
      <span className="text-muted flex items-center gap-1 text-[10.5px]">
        <Clock className="size-3" /> Day resets in
      </span>
      <span className="tabular text-[12.5px] font-semibold">
        {pad(h)}:{pad(m)}:{pad(s)}
      </span>
    </div>
  );
}

function FailedRow({ v }: { v: ChallengeView }) {
  const rule = v.c.failRule === "daily" ? "Max daily loss" : "Max loss";
  const at = v.c.failedAt
    ? new Date(v.c.failedAt).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return (
    <div className="bg-loss/10 flex flex-1 items-center gap-3 rounded-md px-3 text-[12px]">
      <X className="text-loss size-4 shrink-0" />
      <span>
        <strong className="text-loss font-semibold">Failed: {rule} broken</strong>{" "}
        <span className="text-muted">
          {at}. Equity reached {money(v.c.failEquity ?? 0)}, the limit was{" "}
          {money(v.c.failFloor ?? 0)}. This account is read-only now.
        </span>
      </span>
      <Link
        href="/challenges"
        className="bg-foreground text-background ml-auto h-7 shrink-0 rounded-md px-3 text-[12px] leading-7 font-medium"
      >
        Start a new try
      </Link>
    </div>
  );
}

function PassedRow({ v }: { v: ChallengeView }) {
  const last = v.c.phase === v.preset.steps;
  return (
    <div className="bg-foreground/5 flex flex-1 items-center gap-3 rounded-md px-3 text-[12px]">
      <Trophy className="text-brand-ink size-4 shrink-0" />
      <span>
        <strong className="font-semibold">Phase {v.c.phase} passed.</strong>{" "}
        <span className="text-muted">
          Every goal met with {v.check.days} trading days.{" "}
          {last
            ? "Next: the funded account, same loss limits, no target."
            : `Next: Phase ${v.c.phase + 1}, target ${v.preset.targets[v.c.phase]}%.`}
        </span>
      </span>
      <button
        type="button"
        onClick={() => openNextPhase(v.info.id)}
        className="bg-brand text-brand-foreground ml-auto h-7 shrink-0 rounded-md px-3 text-[12px] font-semibold"
      >
        {last ? "Open funded account" : `Open Phase ${v.c.phase + 1}`}
      </button>
    </div>
  );
}
