/** The class's path: each level, what it takes, and who is on it now. */
import { cn } from "@/lib/utils";
import type { Student } from "../class-rules";
import { levelText, type Level, type LevelAt } from "../levels";
import { FLAT_CARD } from "./figures";
import { Face } from "./student-progress";
import { studentCount } from "./words";

/** More faces than this say less than a number does. */
const FACES = 5;

export function LevelsCard({
  levels,
  students,
  at,
}: {
  levels: Level[];
  students: Student[];
  at: Map<string, LevelAt>;
}) {
  const on = (index: number) => students.filter((s) => at.get(s.id)?.index === index);
  const steps = [
    ...levels.map((l, i) => ({ title: l.name, label: `Level ${i + 1}`, text: levelText(l) })),
    { title: "Finished", label: "The end", text: "Every level done" },
  ];
  return (
    <section>
      <h2 className="text-[17px] font-semibold">Levels</h2>
      <p className="text-muted mt-0.5 text-[13.5px]">
        Students move up by keeping the rules, never by how much they make.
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
    </section>
  );
}
