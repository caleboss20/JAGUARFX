"use client";
/**
 * Announces each goal milestone once, calmly: "Goal: halfway. +$1,250 of
 * $2,500 by 31 Mar." Runs on every platform page and checks when your closed
 * trades change. Renders nothing.
 */
import { useEffect } from "react";
import { notify, usePaperAccount } from "@/features/trade/paper-engine";
import { formatMoney } from "@/lib/format";
import { GOALS_KEY, goalProgress, newMilestones, readGoals } from "./goals";

const WORDS: Record<number, string> = {
  25: "a quarter of the way",
  50: "halfway",
  75: "three quarters of the way",
  100: "reached",
};

export function GoalWatcher() {
  const account = usePaperAccount();
  const closedKey = `${account.closed.length}|${account.closed[0]?.id ?? ""}`;
  useEffect(() => {
    try {
      const goals = readGoals(localStorage.getItem(GOALS_KEY));
      if (!goals.length) return;
      const now = Date.now();
      let changed = false;
      const next = goals.map((g) => {
        const p = goalProgress(g, account.closed, now);
        const fresh = newMilestones(g, p.pct);
        if (!fresh.length) return g;
        changed = true;
        const top = fresh[fresh.length - 1];
        const by = new Date(`${g.to}T12:00:00`).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
        });
        notify({
          tone: "neutral",
          title: `Goal: ${WORDS[top]}`,
          detail: `+${formatMoney(p.made)} of ${formatMoney(g.amount)} by ${by}. Keep trading your plan.`,
        });
        return { ...g, told: [...g.told, ...fresh] };
      });
      if (changed) localStorage.setItem(GOALS_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: no milestone notes this visit.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closedKey stands in for account.closed
  }, [closedKey]);
  return null;
}
