/**
 * The top of the Dashboard says where you are on the path: Cub, Wild or
 * Apex, with what that means right now. So the moment you switch to Wild,
 * you feel it: "you're in Wild now, day 12 of 30 to earn Apex".
 */
import Link from "next/link";
import { Cat, Mountain, PawPrint } from "lucide-react";
import { cn } from "@/lib/utils";
import { APEX_WILD_DAYS } from "@/features/trade/apex";
import type { PaperAccountInfo } from "@/features/trade/paper-engine";

const DAY = 86_400_000;

export function levelOf(info: PaperAccountInfo | undefined) {
  if (info?.wild?.apex) return "apex" as const;
  if (info?.wild) return "wild" as const;
  return "cub" as const;
}

export function LevelBanner({ info, now }: { info: PaperAccountInfo | undefined; now: number }) {
  const level = levelOf(info);
  const wild = info?.wild;
  const Icon = level === "apex" ? Mountain : level === "wild" ? PawPrint : Cat;
  const name = level === "apex" ? "Apex" : level === "wild" ? "Wild" : "Cub";

  let line: string;
  let progress: number | null = null;
  if (wild?.blownAt) {
    line = `This ${name} account was blown. It stays on your record. Start a new one when you're ready.`;
  } else if (level === "apex") {
    line = "As real as it gets: your own money, locked, strict rules. Trade it like it's real.";
  } else if (level === "wild" && wild?.graduatedAt) {
    line = "You earned Apex with this account. Its money moved there.";
  } else if (level === "wild" && wild) {
    const day = now ? Math.min(APEX_WILD_DAYS, Math.floor((now - wild.since) / DAY) + 1) : 1;
    progress = day / APEX_WILD_DAYS;
    line = `Day ${day} of ${APEX_WILD_DAYS}. Stay alive and above your start to earn Apex. No resets, no top-ups.`;
  } else {
    line =
      "Learning the moves. Practise freely, reset any time. When you're ready, prove it in Wild.";
  }

  return (
    <section
      className={cn(
        "border-border bg-surface flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3",
        level !== "cub" && "border-brand/40",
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
        {progress !== null && (
          <div className="bg-foreground/[0.06] mt-2 h-1.5 max-w-sm overflow-hidden rounded-full">
            <div className="bg-brand h-full rounded-full" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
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
