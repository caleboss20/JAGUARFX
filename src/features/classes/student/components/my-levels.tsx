/**
 * The mentor's path, with "You are here". Only this student's own place: nobody
 * sees where the others are. It sits in the column beside the open class, so it
 * stays in view while the page scrolls.
 */
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { levelDone, levelText } from "../../shared/rules/levels";
import { studentLevels } from "../../shared/results/performance";
import { SOFT_CARD } from "../../shared/components/figures";
import type { MyClass } from "./my-classes";

export function MyLevels({ open: { cls, me, isWaiting }, now }: { open: MyClass; now: number }) {
  const at = useMemo(() => studentLevels({ cls, students: [me] }, now).get(me.id), [cls, me, now]);
  // Someone still waiting has no place on the path yet, and a class may have no levels.
  if (!at || isWaiting) return null;
  return (
    <section className={cn(SOFT_CARD, "p-4 @xl:col-span-2")}>
      <h3 className="px-1 pt-1 text-[15px] font-semibold">Your levels</h3>
      <p className="text-muted mb-3 px-1 text-[12px] leading-relaxed">
        You move up by keeping the rules. Profit never counts.
      </p>
      <ol className="space-y-1">
        {cls.levels.map((level, i) => {
          const isHere = i === at.index;
          return (
            <li
              key={level.id}
              aria-current={isHere ? "step" : undefined}
              className={cn("rounded-2xl px-3.5 py-3", isHere && "bg-brand/15")}
            >
              <p className="flex items-baseline justify-between gap-2 text-[13.5px] font-semibold">
                <span dir="auto" className="min-w-0 truncate">
                  {level.name}
                </span>
                <span className={cn("shrink-0 text-[11.5px]", !isHere && "text-muted font-normal")}>
                  {i < at.index ? "Done" : isHere ? "You are here" : `Level ${i + 1}`}
                </span>
              </p>
              <p className="text-muted tabular mt-0.5 text-[12px] leading-snug">
                {isHere ? levelDone(level, at.done) : levelText(level)}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
