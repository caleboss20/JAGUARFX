"use client";
/**
 * The live state of a challenge account for the screens: its rules, the
 * goal cards and how much room is left, re-computed as prices move.
 */
import { useSyncExternalStore } from "react";
import { useNow } from "@/features/plan/use-now";
import { useOpenPnl } from "@/features/trade/use-open-pnl";
import {
  peekAccount,
  useAccounts,
  usePaperAccount,
  type PaperAccountInfo,
  type PaperState,
} from "@/features/trade/paper-engine";
import { checkChallenge, firmDay, presetById, rollDay } from "./rules";
import { safetyStatus } from "./safety-stop";

/** Rules check for any challenge account (pure: pass the state and equity in). */
export function challengeView(info: PaperAccountInfo, s: PaperState, equity: number, now: number) {
  const c = info.challenge;
  const preset = c && presetById(c.preset);
  if (!c || !preset) return undefined;
  const ended = !!(c.failedAt || c.passedAt);
  const day = ended || !now ? c : rollDay(c, now, s.balance, equity, s.startingBalance, preset);
  const check = checkChallenge({
    preset,
    phase: c.phase,
    startingBalance: s.startingBalance,
    balance: s.balance,
    equity,
    openTrades: s.positions.length,
    dayBase: day.dayBase ?? s.startingBalance,
    high: day.high ?? s.startingBalance,
    openTimes: [...s.positions, ...s.closed].map((t) => t.openedAt),
    closed: s.closed,
  });
  // Your own safety stop, measured like the firm's rules (only while the account trades).
  const safety =
    c.safety && !ended
      ? safetyStatus(
          {
            preset,
            startingBalance: s.startingBalance,
            equity,
            dayBase: day.dayBase ?? s.startingBalance,
            high: day.high ?? s.startingBalance,
            dayKey: day.dayKey ?? firmDay(now, preset),
          },
          c.safety,
        )
      : undefined;
  const status: "active" | "failed" | "passed" | "funded" = c.failedAt
    ? "failed"
    : c.passedAt
      ? "passed"
      : c.phase === 0
        ? "funded"
        : "active";
  return { info, c, preset, check, equity, state: s, status, safety };
}

export type ChallengeView = NonNullable<ReturnType<typeof challengeView>>;

/** The active account's challenge, live (undefined when it isn't a challenge). */
export function useActiveChallenge(): ChallengeView | undefined {
  const accounts = useAccounts();
  const s = usePaperAccount();
  const openPnl = useOpenPnl();
  const now = useNow();
  const info = accounts.list.find((x) => x.id === accounts.active);
  if (!info?.challenge) return undefined;
  return challengeView(info, s, s.balance + openPnl, now);
}

/** Every challenge account, newest first (balance only for the inactive ones). */
export function useAllChallenges(): ChallengeView[] {
  const accounts = useAccounts();
  const active = usePaperAccount();
  const openPnl = useOpenPnl();
  const now = useNow();
  return accounts.list
    .filter((x) => x.challenge)
    .map((info) => {
      const isActive = info.id === accounts.active;
      const s = isActive ? active : peekAccount(info.id);
      return challengeView(info, s, s.balance + (isActive ? openPnl : 0), now);
    })
    .filter((v): v is ChallengeView => !!v)
    .sort((a, b) => b.c.since - a.c.since);
}

const subscribeSecond = (onChange: () => void) => {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
};
const readSecond = () => Math.floor(Date.now() / 1000) * 1000;
/** The time to the second, for the reset countdown (0 on the server). */
export function useSecond(): number {
  return useSyncExternalStore(subscribeSecond, readSecond, () => 0);
}
