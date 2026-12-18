"use client";
/** The Dashboard's way in to classes: create the first one, or open the one you have. */
import { ButtonLink } from "@/components/ui/button";
import { CLASSES_READY } from "../class-rules";
import { useClasses } from "../use-classes";

export function ClassCard() {
  const { classes } = useClasses();
  if (!CLASSES_READY) return null;
  const [cls] = classes;
  return (
    <div className="bg-surface-raised flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-5">
      <div className="min-w-0">
        <p className="truncate text-[17px] font-semibold">{cls ? cls.name : "Teach on Jaguar"}</p>
        <p className="text-muted mt-0.5 text-[13.5px]">
          {cls
            ? (cls.assignments[0]?.title ?? "No assignment set yet")
            : "Give students an assignment, and let Jaguar check their trades."}
        </p>
      </div>
      <ButtonLink href="/class" variant="secondary" className="h-10">
        {cls ? "Open class" : "See how it works"}
      </ButtonLink>
    </div>
  );
}
