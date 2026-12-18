"use client";
/**
 * The first page a mentor sees, before any form: what a class does for them,
 * what it looks like (three rows of the example class), how it works, and what
 * they can and can't see. One button starts their own class.
 */
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classProgress, type Standing } from "../class-rules";
import type { exampleClass } from "../example-class";
import { HowItWorks, LIFTED_CARD } from "./how-it-works";
import { StudentSummary } from "./student-progress";

/** One student of each kind: the mentor should help, hasn't begun, has finished. */
const SHOWN: Standing[] = ["look", "idle", "done"];

export function MentorWelcome({
  sample,
  now,
  onStart,
  onExample,
}: {
  sample: ReturnType<typeof exampleClass>;
  now: number;
  onStart: () => void;
  onExample: () => void;
}) {
  const [task] = sample.cls.assignments;
  const progress = classProgress(sample.students, task, now);
  const rows = SHOWN.flatMap((s) => progress.find((p) => p.standing === s) ?? []);

  return (
    <div className="@container mx-auto max-w-5xl pb-6">
      <section className="bg-surface-raised grid overflow-hidden rounded-2xl @2xl:grid-cols-[1fr_1.3fr]">
        <div className="flex flex-col justify-center p-7 @2xl:p-10">
          <h1 className="font-display text-[34px] leading-[1.08] font-semibold tracking-tight @3xl:text-[46px]">
            Lead the way.
            <br />
            See who follows.
          </h1>
          <p className="text-muted mt-4 max-w-md text-[15.5px] leading-relaxed">
            You teach the strategy. Jaguar shows you who practised it, who broke your limits and who
            hasn&apos;t started, so you don&apos;t have to ask for screenshots.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={onStart} className="h-11 px-6 font-semibold">
              Create a class
            </Button>
            <Button variant="secondary" onClick={onExample} className="h-11 px-5">
              See an example
            </Button>
          </div>
        </div>
        <div className="relative h-64 @2xl:h-[410px]">
          <Image
            src="/class/mentor-call.webp"
            alt="A mentor at home, talking to a student on a laptop video call"
            fill
            preload
            sizes="(min-width: 1024px) 580px, 100vw"
            // The mentor sits at the top right; keep them when the photo is cropped.
            className="object-cover object-right-top"
          />
        </div>
      </section>

      <section className="mt-12 grid items-center gap-8 @2xl:grid-cols-[1fr_1.15fr]">
        <div>
          <h2 className="font-display text-[26px] leading-tight font-semibold tracking-tight">
            Know who needs you before the next lesson
          </h2>
          <p className="text-muted mt-3 max-w-sm text-[14.5px] leading-relaxed">
            Students who broke a limit come first. Open one to see every trade, what they risked and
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
          <p className="text-muted mt-2.5 text-[12px]">
            Example. Names and trades are made up; the faces are stock photos.
          </p>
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
