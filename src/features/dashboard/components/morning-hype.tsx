"use client";
/**
 * The first visit of a new day, on a streak: a short, playful push to keep
 * going (see hype.ts). Once a day, closes with a click, and "Turn these off"
 * switches it off for good (Settings > Morning hype brings it back).
 */
import { useEffect, useMemo, useState } from "react";
import { useProfile } from "@/features/auth/profile";
import { useFocus } from "@/features/challenge/focus";
import { dayKey } from "@/features/journal/journal-stats";
import { useNow } from "@/features/plan/use-now";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  callName,
  WIN_GREETING_PREF,
  WIN_NAME_PREF,
  type Greeting,
} from "@/features/trade/win-greeting";
import { cn } from "@/lib/utils";
import { HYPE_PREF, HYPE_SEEN, hypeLine, shouldHype } from "../hype";
import { computeStreak, readPracticeDays, readStreakSince } from "../streak";

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];
/** The day the card was shown in this visit (it stays until you close it). */
let shownOn = "";

export function MorningHype() {
  const account = usePaperAccount();
  const now = useNow();
  const focus = useFocus();
  const profile = useProfile();
  const [pref, setPref] = useLocalPref<string>(HYPE_PREF, "on");
  const [seen, setSeen] = useLocalPref<string>(HYPE_SEEN, "");
  const [greeting] = useLocalPref<Greeting>(WIN_GREETING_PREF, "unset");
  const [ownName] = useLocalPref<string>(WIN_NAME_PREF, "");
  const [closed, setClosed] = useState(false);

  const streak = useMemo(() => {
    if (!now) return null;
    const since = readStreakSince();
    const times = [
      ...account.positions.map((p) => p.openedAt),
      ...account.closed.map((t) => t.openedAt),
      ...readPracticeDays(),
    ].filter((t) => t >= since);
    return computeStreak(times, now);
  }, [account, now]);

  // Wait for the account, and for the first-visit question to be answered.
  const ready = !!streak && !!now && profile !== undefined && focus !== null && focus !== "unknown";
  const today = now ? dayKey(now) : "";
  const due =
    ready && shouldHype({ streak: streak!.current, now: now!, seen, off: pref === "off" });
  // Seen today: marked at once (a reload won't show it again); this visit keeps showing it.
  useEffect(() => {
    if (!due) return;
    shownOn = today;
    setSeen(today);
  }, [due, today, setSeen]);
  const open = !closed && ready && (due || shownOn === today);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosed(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !streak || !now) return null;
  const name = callName(greeting, ownName) ?? profile?.name;
  const days = streak.current;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hype-title"
      onClick={() => setClosed(true)}
      className="animate-fade-in fixed inset-0 z-[70] grid place-items-center bg-black/45 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface animate-fade-up w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl"
      >
        <p className="text-brand-ink text-[12px] font-semibold tracking-[0.12em] uppercase">
          Good to see you
        </p>
        <p id="hype-title" className="mt-3 text-[44px] leading-none font-bold tracking-tight">
          <span className="tabular">{days}</span>
          <span className="text-muted ml-2 text-[16px] font-semibold tracking-normal">
            days in a row
          </span>
        </p>
        <ol className="mt-4 flex justify-center gap-1.5" aria-label="The last 7 days">
          {streak.week.map((d) => (
            <li key={d.key} className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full text-[11px] font-semibold",
                  d.active
                    ? "bg-brand text-white"
                    : d.today
                      ? "border-brand text-brand-ink border border-dashed"
                      : "bg-foreground/[0.06] text-muted",
                )}
                aria-label={d.active ? "Showed up" : d.today ? "Today" : "Missed"}
              >
                {d.active ? "✓" : ""}
              </span>
              <span className="text-muted text-[10px]">
                {DAY_LETTER[new Date(`${d.key}T12:00:00`).getDay()]}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-[16px] leading-relaxed font-medium text-pretty">
          {hypeLine(name ?? "", days, now)}
        </p>
        <p className="text-muted mt-2 text-[12.5px]">
          {streak.doneToday
            ? `Today already counts. Come back tomorrow for day ${days + 1}.`
            : `One trade or one backtest today makes it ${days + 1}.`}
        </p>
        <button
          type="button"
          autoFocus
          onClick={() => setClosed(true)}
          className="bg-brand mt-5 h-11 w-full rounded-xl text-[15px] font-semibold text-white hover:opacity-90"
        >
          Let&apos;s go
        </button>
        <button
          type="button"
          onClick={() => {
            setPref("off");
            setClosed(true);
          }}
          className="text-muted hover:text-foreground mt-3 text-[12px] underline-offset-2 hover:underline"
        >
          Turn these off
        </button>
      </div>
    </div>
  );
}
