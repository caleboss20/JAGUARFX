"use client";
/**
 * The class's part of the order form: which assignment this trade is for, the rules
 * the mentor set for it (always in view, with the mentor's name, so a student knows
 * whose rules they are and why Jaguar didn't ask for their own), the
 * mentor's questions, and any rule it would break, said before the order is
 * placed. A rule the mentor made a must stops the order and says what to change;
 * the others only tell.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { marketName } from "../../shared/rules/class-rules";
import { useRiskSet } from "@/features/plan/plan-store";
import type { Assignment } from "../../shared/rules/class-rules";
import { breakDetail, rulesText, type Break } from "../../shared/rules/trade-rules";
import { MOST_LETTERS, PRACTICE, type Desk } from "../use-class-desk";
import { shortDay } from "../../shared/components/words";

const LABEL = "text-muted text-[10px] font-medium";
const BOX = "border-border bg-surface mt-1 w-full rounded-md border px-2 text-[11px]";

/** Everything it shows comes from useClassDesk; it decides nothing itself. */
export function ClassDesk({ desk }: { desk: Desk }) {
  const { cls, task, open, check } = desk;
  if (!cls)
    return (
      <Frame title="Trading for a class">
        <p className="text-muted leading-relaxed">
          {desk.problem
            ? `${desk.problem} Until then, a trade here is only practice.`
            : desk.isKnown
              ? "You aren't in this class any more, so a trade here is only practice. Your mentor doesn't see it."
              : "Getting your assignment..."}
        </p>
      </Frame>
    );
  const lines = (breaks: Break[]) =>
    task && (
      <ul className="tabular mt-0.5 space-y-0.5">
        {breaks.map((b) => (
          <li key={b}>{breakDetail(b, task, marketName(task.symbol))}</li>
        ))}
      </ul>
    );
  return (
    <Frame title={cls.settings.name}>
      {open.length === 0 ? (
        <p className="text-muted leading-relaxed">
          No assignment is open right now, so a trade here is only practice. Your mentor
          doesn&apos;t see it.
        </p>
      ) : (
        <>
          <label className="block">
            <span className={LABEL}>This trade is for</span>
            <select
              value={task?.id ?? PRACTICE}
              onChange={(e) => desk.setTask(e.target.value)}
              className={cn(BOX, "h-8")}
            >
              {open.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
              <option value={PRACTICE}>Practice, not for the class</option>
            </select>
          </label>
          <p className="text-muted tabular">
            {task
              ? `${desk.made} of ${task.trades} trades made${desk.waiting > 0 ? `, ${desk.waiting} open` : ""}. Due ${shortDay(task.dueAt)}.`
              : "Your mentor won't see this one."}
          </p>
        </>
      )}

      {task && <MentorRules task={task} mentorName={cls.settings.mentorName} />}

      {task && cls.settings.strategies.length > 0 && (
        <div role="group" aria-label="Strategy">
          <span className={LABEL}>Strategy</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {cls.settings.strategies.map((s) => (
              <button
                key={s}
                type="button"
                dir="auto"
                aria-pressed={desk.strategy === s}
                onClick={() => desk.setStrategy(desk.strategy === s ? null : s)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[10.5px] font-medium",
                  desk.strategy === s
                    ? "bg-foreground text-background border-foreground"
                    : "border-border hover:bg-foreground/5",
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {task?.questions.map((q) => (
        <label key={q} className="block">
          <span dir="auto" className={cn(LABEL, "block leading-snug")}>
            {q}
          </span>
          <textarea
            dir="auto"
            rows={2}
            maxLength={MOST_LETTERS}
            value={desk.typed[q] ?? ""}
            onChange={(e) => desk.answer(q, e.target.value)}
            className={cn(BOX, "resize-y py-1.5 leading-snug")}
          />
        </label>
      ))}
      {desk.hasAddress && (
        <p role="alert" className="text-brand-ink font-medium">
          Leave web addresses out of your answers.
        </p>
      )}

      {check.blocks.length > 0 && (
        <div
          role="alert"
          className="bg-brand/10 text-brand-ink rounded-md px-2.5 py-2 leading-snug"
        >
          <p className="font-semibold">Your mentor says this must be followed:</p>
          {lines(check.blocks)}
        </div>
      )}
      {check.warns.length > 0 && (
        <div className="leading-snug">
          <p className="font-semibold">
            {check.warns.includes("market")
              ? "This trade won't count:"
              : "Your mentor will see that this trade breaks a rule:"}
          </p>
          {lines(check.warns)}
        </div>
      )}
    </Frame>
  );
}

/** Whose rules count for this trade, and what they are. */
function MentorRules({ task, mentorName }: { task: Assignment; mentorName: string }) {
  const hasOwn = useRiskSet();
  const rules = rulesText(task);
  return (
    <div className="bg-surface-raised rounded-lg px-3 py-2.5">
      <p className="text-[11.5px] font-semibold">
        Rules set by <bdi>{mentorName}</bdi>, your mentor
      </p>
      <ul className="tabular mt-1.5 space-y-1 text-[11px]">
        {rules.length === 0 && <li>No rules for this assignment.</li>}
        {rules.map((rule) => (
          <li key={rule} className="first-letter:uppercase">
            {rule}
          </li>
        ))}
      </ul>
      <p className="text-muted mt-2 leading-relaxed">
        {hasOwn
          ? "Your own guardrails count here too."
          : "You don't need to set guardrails for this trade. Jaguar asks for yours when you practise on your own."}
      </p>
    </div>
  );
}

const Frame = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-border space-y-2.5 border-y py-3 text-[10.5px]">
    <h3 dir="auto" className="truncate text-[12px] font-semibold">
      {title}
    </h3>
    {children}
  </section>
);
