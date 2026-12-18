"use client";
/** The class's path: each level, what it takes, and who is on it now. */
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Student } from "../../shared/rules/class-rules";
import {
  levelText,
  type Level,
  type LevelAt,
  type LevelMove as Move,
} from "../../shared/rules/levels";
import { FLAT_CARD } from "../../shared/components/figures";
import { Select } from "../../shared/components/form-field";
import { LevelMove, type LevelActions } from "./level-move";
import { Face } from "../../shared/components/face";
import { studentCount } from "../../shared/components/words";

/** More faces than this say less than a number does. */
const FACES = 5;

export function LevelsCard({
  levels,
  students,
  at,
  moves,
  timeZone,
  ...actions
}: {
  levels: Level[];
  students: Student[];
  at: Map<string, LevelAt>;
  moves: Move[];
  timeZone: string;
} & LevelActions) {
  const [pickedId, setPicked] = useState("");
  const picked = students.find((s) => s.id === pickedId);
  const pickedAt = at.get(pickedId);
  /** Waiting for the mentor to tick off a goal. */
  const waiting = students.filter((s) => levels[at.get(s.id)?.index ?? -1]?.goal === "own");
  const on = (index: number) => students.filter((s) => at.get(s.id)?.index === index);
  const steps = [
    ...levels.map((l, i) => ({ title: l.name, label: `Level ${i + 1}`, text: levelText(l) })),
    { title: "Finished", label: "The end", text: "Every level done" },
  ];
  return (
    <section>
      <h2 className="text-[17px] font-semibold">Levels</h2>
      <p className="text-muted mt-0.5 text-[13.5px]">
        Students move up by themselves when they finish a level. Profit never counts.
      </p>
      <ol className="mt-3 grid gap-5 @lg:grid-cols-2 @3xl:grid-cols-4">
        {steps.map((step, i) => {
          const here = on(i);
          return (
            <li key={i} className={cn(FLAT_CARD, "flex flex-col p-5")}>
              <p className="text-muted text-[12.5px]">{step.label}</p>
              <p dir="auto" className="mt-0.5 text-[16px] font-semibold">
                {step.title}
              </p>
              <p className="text-muted tabular mt-1 text-[13px] leading-snug">{step.text}</p>
              {students.length > 0 && (
                <div className="mt-auto pt-5">
                  <div className="flex h-8 -space-x-2">
                    {here.slice(0, FACES).map((s) => (
                      <Face
                        key={s.id}
                        student={s}
                        className="ring-surface-raised size-8 text-[11px] ring-2"
                      />
                    ))}
                  </div>
                  <p className="tabular mt-2 text-[13px] font-medium">
                    {here.length === 0 ? "Nobody here now" : `${studentCount(here.length)} here`}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {students.length > 0 && (
        <div className={cn(FLAT_CARD, "mt-5 grid items-start gap-5 p-5 @2xl:grid-cols-2")}>
          <Select
            id="move-student"
            label="Move a student yourself (optional)"
            hint={
              waiting.length > 0
                ? `Waiting for you to tick off a goal: ${waiting.map((s) => s.name).join(", ")}.`
                : "For a student who was already good, or to put right a mistake."
            }
            value={pickedId}
            onChange={(e) => setPicked(e.target.value)}
          >
            <option value="">Pick a student</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          {picked && pickedAt && (
            <LevelMove
              key={picked.id}
              student={picked}
              levels={levels}
              at={pickedAt}
              moves={moves}
              timeZone={timeZone}
              {...actions}
            />
          )}
        </div>
      )}
    </section>
  );
}
