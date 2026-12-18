"use client";

/**
 * The comeback plan's state for the screens (Dashboard card, order ticket).
 *
 * Saved as one small value, `jaguar-comeback` (user data, so it follows the
 * account to other devices): which setback it answers, and whether you
 * started, ended or set the plan aside. Read through parseStored, so a
 * damaged value is simply "no plan", never a crash. The maths is in
 * comeback.ts.
 */
import { asRecord, parseStored } from "@/lib/stored";
import { useNow } from "@/features/plan/use-now";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { peekAccount, useAccounts, usePaperAccount } from "@/features/trade/paper-engine";
import {
  comebackProgress,
  comebackRisk,
  latestSetback,
  setbackCauses,
  type ComebackPlan,
  type ComebackProgress,
  type Setback,
  type SetbackCause,
} from "./comeback";

export const COMEBACK_KEY = "jaguar-comeback";

/** What's saved: the setback it answers, and what you did with the plan. */
type Saved = {
  setbackAt: number;
  startedAt?: number;
  riskPct?: number;
  /** "Not now", or ended early, or closed after finishing: the card goes away. */
  closedAt?: number;
};

/** A saved value that makes sense, or null (damaged or old values are ignored). */
export function readSaved(raw: string): Saved | null {
  const v = asRecord<Record<string, unknown>>(parseStored<unknown>(raw, null));
  if (!v || typeof v.setbackAt !== "number" || !Number.isFinite(v.setbackAt)) return null;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
  const riskPct = num(v.riskPct);
  return {
    setbackAt: v.setbackAt,
    startedAt: num(v.startedAt),
    riskPct: riskPct !== undefined && riskPct > 0 && riskPct <= 100 ? riskPct : undefined,
    closedAt: num(v.closedAt),
  };
}

export type Comeback = {
  setback: Setback;
  causes: SetbackCause[];
  /** The suggested risk per trade (%). */
  suggestedRisk: number;
  /** Set once you start it. */
  plan: ComebackPlan | null;
  progress: ComebackProgress | null;
  start: (riskPct: number) => void;
  /** Not now / end it / close it after finishing. */
  close: () => void;
};

/** The comeback plan to show now, or null (no recent setback, or you closed it). */
export function useComeback(): Comeback | null {
  const { list } = useAccounts();
  const now = useNow();
  const account = usePaperAccount();
  const [raw, setRaw] = useLocalPref<string>(COMEBACK_KEY, "");
  const setback = now ? latestSetback(list, now) : null;
  const saved = readSaved(raw);
  const mine = saved && setback && saved.setbackAt === setback.at ? saved : null;

  // The blown account's own trades: what most likely did it, and the risk to suggest.
  const blown = setback ? peekAccount(setback.accountId) : null;
  const advice = blown && {
    causes: setbackCauses(blown.closed, blown.startingBalance),
    suggestedRisk: comebackRisk(blown.closed, blown.startingBalance),
  };

  if (!setback || !advice || mine?.closedAt) return null;
  const plan: ComebackPlan | null =
    mine?.startedAt !== undefined && mine.riskPct !== undefined
      ? { setbackAt: setback.at, startedAt: mine.startedAt, riskPct: mine.riskPct }
      : null;
  return {
    setback,
    ...advice,
    plan,
    progress: plan ? comebackProgress(plan, account.closed, account.startingBalance) : null,
    start: (riskPct) =>
      setRaw(JSON.stringify({ setbackAt: setback.at, startedAt: Date.now(), riskPct })),
    close: () =>
      setRaw(JSON.stringify({ ...(mine ?? { setbackAt: setback.at }), closedAt: Date.now() })),
  };
}
