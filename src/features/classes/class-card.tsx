"use client";
/** The Dashboard's way in to classes: create the first one, or open the ones you have. */
import { ButtonLink } from "@/components/ui/button";
import { addressOf } from "./shared/class-places";
import { CLASSES_READY } from "./shared/rules/class-rules";
import { useClasses } from "./mentor/use-classes";

/** Hidden with the rest of the classes until they go live (CLASSES_READY). */
export function ClassCard() {
  const { classes } = useClasses();
  if (!CLASSES_READY) return null;
  const [cls] = classes;
  const several = classes.length > 1;
  const href =
    cls && !several ? addressOf({ at: "class", classId: cls.id, example: false }) : "/class";
  return (
    <div className="bg-surface-raised flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-5">
      <div className="min-w-0">
        <p className="truncate text-[17px] font-semibold">
          {several ? "Your classes" : cls ? cls.name : "Teach on Jaguar"}
        </p>
        <p className="text-muted mt-0.5 text-[13.5px]">
          {several
            ? classes.map((c) => c.name).join(", ")
            : cls
              ? (cls.assignments[0]?.title ?? "No assignment set yet")
              : "Give students an assignment, and let Jaguar check their trades."}
        </p>
      </div>
      <ButtonLink href={href} variant="secondary" className="h-10">
        {several ? "Open classes" : cls ? "Open class" : "See how it works"}
      </ButtonLink>
    </div>
  );
}
