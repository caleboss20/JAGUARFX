"use client";
/**
 * The first page a mentor sees, before any form: why they would teach here
 * (welcome-hero.tsx), what a class looks like (three rows of the example class),
 * how it works, and what they can and can't see. One button starts their own class.
 */
import { cn } from "@/lib/utils";
import { classProgress, type Standing } from "../../shared/rules/class-rules";
import type { ClassGroup } from "../../shared/results/mentor-dashboard";
import { HowItWorks, LIFTED_CARD } from "./how-it-works";
import { StudentSummary } from "./student-progress";
import { WelcomeHero } from "./welcome-hero";

/** One student of each kind: the mentor should help, hasn't begun, has finished. */
const SHOWN: Standing[] = ["look", "idle", "done"];

export function MentorWelcome({
  sample,
  now,
  onStart,
  onExample,
}: {
  sample: ClassGroup;
  now: number;
  onStart: () => void;
  onExample: () => void;
}) {
  const [task] = sample.cls.assignments;
  const progress = classProgress(sample.students, task, now);
  const rows = SHOWN.flatMap((s) => progress.find((p) => p.standing === s) ?? []);

  return (
    <div className="@container mx-auto max-w-5xl pb-6">
      <WelcomeHero onStart={onStart} onExample={onExample} />

      <section className="mt-16 grid items-center gap-8 @2xl:grid-cols-[1fr_1.15fr]">
        <div>
          <h2 className="font-display text-[26px] leading-tight font-semibold tracking-tight">
            Know who needs you before the next lesson
          </h2>
          <p className="text-muted mt-3 max-w-sm text-[14.5px] leading-relaxed">
            Students who broke a rule come first. Open one to see every trade, what they risked and
            how it ended.
          </p>
        </div>
        <div>
          <ul className="space-y-2">
            {rows.map((p) => (
              <li
                key={p.student.id}
                className="border-border bg-surface flex items-center gap-3.5 rounded-xl border px-4 py-3"
              >
                <StudentSummary progress={p} needed={task.trades} />
              </li>
            ))}
          </ul>
          <p className="text-muted mt-2.5 text-[12px]">Example class</p>
        </div>
      </section>

      <HowItWorks />

      <section
        className={cn(LIFTED_CARD, "mt-12 grid gap-x-8 gap-y-6 p-6 @2xl:grid-cols-2 @2xl:p-8")}
      >
        <div>
          <h2 className="text-[16px] font-semibold">What you can see</h2>
          <p className="text-muted mt-1.5 text-[14px] leading-relaxed">
            The trades a student takes in your class, and how far they are with each assignment.
          </p>
        </div>
        <div>
          <h2 className="text-[16px] font-semibold">What stays private</h2>
          <p className="text-muted mt-1.5 text-[14px] leading-relaxed">
            Their own practice accounts, journal and notes. Students are told this before they join.
          </p>
        </div>
      </section>
    </div>
  );
}
