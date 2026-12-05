/**
 * The top of the Dashboard says where you are on the path: Cub, Wild or
 * Apex, with what that means right now. In Wild it shows the road to Apex in
 * plain numbers: days in a row above your line, and how close you are to the
 * 5% target (apex.ts wildRound). The target and the line never move.
 */
import Link from "next/link";
import { Cat, Mountain, PawPrint } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import {
  APEX_MIN_TRADING_DAYS,
  APEX_TARGET_PERCENT,
  APEX_WILD_DAYS,
  wildRound,
} from "@/features/trade/apex";
import type { PaperAccountInfo } from "@/features/trade/paper-engine";

export function levelOf(info: PaperAccountInfo | undefined) {
  if (info?.wild?.apex) return "apex" as const;
  if (info?.wild) return "wild" as const;
  return "cub" as const;
}

function Meter({ label, value, done }: { label: string; value: number; done: boolean }) {
  return (
    <div className="min-w-[150px] flex-1">
      <p className="text-muted text-[11.5px]">{label}</p>
      <div className="bg-foreground/[0.06] mt-1 h-1.5 overflow-hidden rounded-full">
        <div
          className={cn("h-full rounded-full", done ? "bg-profit" : "bg-brand")}
          style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
        />
      </div>
    </div>
  );
}

export function LevelBanner({
  info,
  now,
  balance,
  start,
  tradeTimes,
}: {
  info: PaperAccountInfo | undefined;
  now: number;
  balance: number;
  start: number;
  /** When this account's trades opened (ms), for the trading-days rule. */
  tradeTimes?: number[];
}) {
  const level = levelOf(info);
  const wild = info?.wild;
  const Icon = level === "apex" ? Mountain : level === "wild" ? PawPrint : Cat;
  const name = level === "apex" ? "Apex" : level === "wild" ? "Wild" : "Cub";

  let line: string;
  let meters: React.ReactNode = null;
  let warn = false;
  if (wild?.blownAt) {
    line = `This ${name} account was blown. It stays on your record. Start a new one when you're ready.`;
  } else if (level === "apex") {
    line = "As real as it gets: your own money, locked, strict rules. Trade it like it's real.";
  } else if (level === "wild" && wild?.graduatedAt) {
    line = "You earned Apex with this account. Its money moved there.";
  } else if (level === "wild" && wild && now) {
    const r = wildRound({ ...wild, start, balance, now, tradeTimes });
    const pct = `${r.pct >= 0 ? "+" : ""}${r.pct.toFixed(1)}%`;
    if (r.belowLine) {
      warn = true;
      line = `You're below your line (${formatMoney(r.line)}), so your 30-day count is paused. Get back above it to start again from day 1. Your target stays ${formatMoney(r.target)}.`;
    } else if (!r.timeDone) {
      line = `Day ${r.days + 1} of ${APEX_WILD_DAYS} · traded on ${r.tradingDays} of ${APEX_MIN_TRADING_DAYS} days needed · ${pct} so far, target +${APEX_TARGET_PERCENT}% (${formatMoney(r.target)}) · your line is ${formatMoney(r.line)}.`;
      if (r.nearLine) {
        warn = true;
        line += ` You're ${formatMoney(balance - r.line)} from it: smaller trades for now.`;
      }
    } else if (!r.tradingDaysDone) {
      line = `Your ${APEX_WILD_DAYS} days are done, but you traded on ${r.tradingDays} different days. Apex needs ${APEX_MIN_TRADING_DAYS}, so one lucky trade can't carry you there. Trade on ${APEX_MIN_TRADING_DAYS - r.tradingDays} more.`;
    } else if (!r.targetHit) {
      line = `Your ${APEX_WILD_DAYS} days are done. You're at ${pct}; Apex opens at +${APEX_TARGET_PERCENT}% (${formatMoney(r.target)}). Keep trading in Wild, no rush.`;
    } else {
      line = `You did it: ${pct} after ${APEX_WILD_DAYS} days above your line. Apex is open.`;
    }
    meters = (
      <div className="mt-2 flex max-w-xl flex-wrap gap-x-5 gap-y-2">
        <Meter
          label={`Days above your line: ${Math.min(r.days, APEX_WILD_DAYS)} of ${APEX_WILD_DAYS}`}
          value={r.days / APEX_WILD_DAYS}
          done={r.timeDone}
        />
        <Meter
          label={`Target: ${pct} so far, need +${APEX_TARGET_PERCENT}%`}
          value={r.pct / APEX_TARGET_PERCENT}
          done={r.targetHit}
        />
      </div>
    );
  } else if (level === "wild") {
    line = "Stay above your line for 30 days and end 5% up to earn Apex.";
  } else {
    line =
      "Learning the moves. Practise freely, reset any time. When you're ready, prove it in Wild.";
  }

  return (
    <section
      className={cn(
        "border-border bg-surface flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3",
        level !== "cub" && "border-brand/40",
        warn && "border-loss/40",
      )}
    >
      <span className="bg-brand grid size-9 shrink-0 place-items-center rounded-full">
        <Icon className="size-[18px] text-white" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">
          {name} account
          {info?.name && info.name !== name && (
            <span className="text-muted font-normal"> · {info.name}</span>
          )}
        </p>
        <p className="text-muted text-[12.5px] leading-snug">{line}</p>
        {meters}
      </div>
      <Link
        href="/settings"
        className="text-muted hover:text-foreground shrink-0 text-[12.5px] font-medium"
      >
        Your level
      </Link>
    </section>
  );
}
