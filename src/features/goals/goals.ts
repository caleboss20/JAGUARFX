/**
 * Trading goals: "$2,500 by 31 March", "$10,000 in 2027". Progress is the
 * result of the trades you closed between the goal's first and last day, in
 * the account you're trading. Milestones at 25%, 50%, 75% and 100% are
 * announced once each, calmly (goal-watcher.tsx); the Dashboard shows the
 * bars (goals-card.tsx). Pure: goals.test.ts.
 */
import { dayKey } from "@/features/journal/journal-stats";
import { parseStored } from "@/lib/stored";

export const GOALS_KEY = "jaguar-goals";
/** The points along the way that get a short note when you pass them. */
export const MILESTONES = [25, 50, 75, 100] as const;

export type Goal = {
  id: string;
  /** Profit to reach, in dollars. */
  amount: number;
  /** First and last day that count, local days ("2026-12-12"). */
  from: string;
  to: string;
  /** Milestones already announced. */
  told: number[];
  createdAt: number;
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Saved goals read safely: anything odd is left out. */
export function readGoals(raw: string | null): Goal[] {
  return parseStored<Partial<Goal>[]>(raw, []).flatMap((g) =>
    typeof g.id === "string" &&
    typeof g.amount === "number" &&
    g.amount > 0 &&
    typeof g.from === "string" &&
    DAY_RE.test(g.from) &&
    typeof g.to === "string" &&
    DAY_RE.test(g.to)
      ? [
          {
            id: g.id,
            amount: g.amount,
            from: g.from,
            to: g.to,
            told: Array.isArray(g.told) ? g.told.filter((m) => typeof m === "number") : [],
            createdAt: typeof g.createdAt === "number" ? g.createdAt : 0,
          },
        ]
      : [],
  );
}

export type GoalProgress = {
  made: number;
  /** 0-100 and beyond; never below 0. */
  pct: number;
  /** Whole days left, including today (0 once the goal's last day has passed). */
  daysLeft: number;
  reached: boolean;
  over: boolean;
};

export function goalProgress(
  goal: Pick<Goal, "amount" | "from" | "to">,
  closed: { pnl: number; closedAt: number }[],
  now: number,
): GoalProgress {
  const made = closed
    .filter((t) => {
      const d = dayKey(t.closedAt);
      return d >= goal.from && d <= goal.to;
    })
    .reduce((a, t) => a + t.pnl, 0);
  const pct = Math.max(0, (made / goal.amount) * 100);
  const today = dayKey(now);
  const end = new Date(`${goal.to}T12:00:00`).getTime();
  const start = new Date(`${today}T12:00:00`).getTime();
  const daysLeft = today > goal.to ? 0 : Math.round((end - start) / 86_400_000) + 1;
  return { made, pct, daysLeft, reached: pct >= 100, over: today > goal.to };
}

/** Milestones passed but not announced yet, lowest first. */
export function newMilestones(goal: Pick<Goal, "told">, pct: number): number[] {
  return MILESTONES.filter((m) => pct >= m && !goal.told.includes(m));
}

/** The last day of a period starting today, for the "by when" choices. */
export function periodEnd(kind: "week" | "month" | "3months" | "year", now: number): string {
  const d = new Date(now);
  if (kind === "week") d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); // this Sunday
  if (kind === "month") d.setMonth(d.getMonth() + 1, 0); // last day of this month
  if (kind === "3months") d.setMonth(d.getMonth() + 3);
  if (kind === "year") d.setMonth(11, 31);
  return dayKey(d.getTime());
}
