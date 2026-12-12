"use client";
/**
 * Dashboard: your goals. Each one is a bar from $0 to its amount, with what
 * you've made, the days left, and whether you're on pace. Add a goal in one
 * line: an amount and "by when". Milestones are announced by goal-watcher.tsx.
 */
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { dayKey } from "@/features/journal/journal-stats";
import { useNow } from "@/features/plan/use-now";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GOALS_KEY, goalProgress, periodEnd, readGoals, type Goal } from "./goals";

const PERIODS = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "3months", label: "In 3 months" },
  { id: "year", label: "This year" },
  { id: "custom", label: "By a date..." },
] as const;

const niceDay = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function GoalsCard() {
  const [raw, setRaw] = useLocalPref<string>(GOALS_KEY, "");
  const goals = readGoals(raw);
  const save = (list: Goal[]) => setRaw(JSON.stringify(list));
  const account = usePaperAccount();
  const now = useNow();
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("month");
  const [custom, setCustom] = useState("");
  if (!now) return null;

  const add = () => {
    const value = Number(amount);
    const to = period === "custom" ? custom : periodEnd(period, now);
    if (!(value > 0) || !to) return;
    save([
      ...goals,
      {
        id: Math.random().toString(36).slice(2, 10),
        amount: value,
        from: dayKey(now),
        to,
        told: [],
        createdAt: now,
      },
    ]);
    setAdding(false);
    setAmount("");
  };

  return (
    <section className="border-border bg-surface rounded-xl border p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Your goals</h2>
          <p className="text-muted mt-0.5 text-[12px]">
            Profit from trades you close between the goal&apos;s dates, in this account.
          </p>
        </div>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="border-border hover:bg-foreground/[0.04] flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium"
          >
            <Plus className="size-3.5" /> Add a goal
          </button>
        )}
      </div>

      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]"
        >
          <span>Make</span>
          <label className="border-border focus-within:border-brand flex h-8 items-center rounded-md border px-2">
            <span className="text-muted">$</span>
            <input
              autoFocus
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="2500"
              aria-label="Goal amount in dollars"
              className="tabular w-20 bg-transparent px-1 outline-none"
            />
          </label>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as typeof period)}
            aria-label="By when"
            className="border-border bg-surface h-8 rounded-md border px-2"
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {period === "custom" && (
            <input
              type="date"
              value={custom}
              min={dayKey(now)}
              onChange={(e) => setCustom(e.target.value)}
              aria-label="Last day of the goal"
              className="border-border bg-surface h-8 rounded-md border px-2"
            />
          )}
          <button
            type="submit"
            disabled={!(Number(amount) > 0) || (period === "custom" && !custom)}
            className="bg-brand h-8 rounded-md px-3 font-semibold text-white disabled:opacity-40"
          >
            Save goal
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="text-muted hover:text-foreground h-8 px-2"
          >
            Cancel
          </button>
        </form>
      )}

      {goals.length === 0 && !adding && (
        <p className="text-muted mt-3 text-[12.5px]">
          No goals yet. Something like &ldquo;$2,500 in 3 months&rdquo; gives your trading a
          direction, and Jaguar marks each quarter of the way.
        </p>
      )}

      <ul className="mt-4 space-y-4">
        {goals.map((g) => {
          const p = goalProgress(g, account.closed, now);
          const totalDays =
            Math.round(
              (new Date(`${g.to}T12:00:00`).getTime() - new Date(`${g.from}T12:00:00`).getTime()) /
                86_400_000,
            ) + 1;
          const timeShare = totalDays > 0 ? Math.min(1, (totalDays - p.daysLeft) / totalDays) : 1;
          const onPace = p.pct / 100 >= timeShare;
          return (
            <li key={g.id} className="group">
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="font-semibold">
                  {formatMoney(g.amount)}{" "}
                  <span className="text-muted font-normal">by {niceDay(g.to)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-muted tabular text-[11.5px]">
                    {p.reached
                      ? "Reached"
                      : p.over
                        ? "Time's up"
                        : `${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left`}
                  </span>
                  <button
                    type="button"
                    onClick={() => save(goals.filter((x) => x.id !== g.id))}
                    aria-label={`Remove the goal of ${formatMoney(g.amount)}`}
                    className="text-muted hover:text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </div>
              <div className="bg-foreground/[0.07] mt-1.5 h-2 overflow-hidden rounded-full">
                <div
                  className="bg-brand h-full rounded-full"
                  style={{ width: `${Math.min(100, p.pct)}%` }}
                />
              </div>
              <p className="text-muted mt-1 text-[11.5px]">
                <span
                  className={cn("tabular font-medium", p.made >= 0 ? "text-profit" : "text-loss")}
                >
                  {p.made >= 0 ? "+" : "−"}
                  {formatMoney(Math.abs(p.made))}
                </span>{" "}
                so far, {Math.floor(p.pct)}%
                {!p.reached && !p.over && (onPace ? " · on pace" : " · behind pace, still time")}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
