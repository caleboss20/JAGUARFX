"use client";
/**
 * The Class page, and the only thing it decides is whose side to show:
 *
 *   a student            student/components/learning-page.tsx
 *   a mentor             mentor/components/mentor-pages.tsx
 *   neither, so far      class-choice.tsx asks whether they learn or teach
 *
 * Someone can be both: then the web address decides (class-places.ts). The
 * example classes open only from "See an example" and are never saved.
 */
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useNow } from "@/features/plan/use-now";
import { ClassChoice } from "./class-choice";
import { placeOf } from "./shared/class-places";
import { MentorPages } from "./mentor/components/mentor-pages";
import { useClasses } from "./mentor/use-classes";
import { Opening } from "./shared/components/opening";
import { exampleClasses } from "./shared/example/example-class";
import { LearningPage } from "./student/components/learning-page";
import { useJoined } from "./student/use-joined";

/** Reads the address and this person's classes, then hands over to one side. */
export function ClassPage() {
  const place = placeOf(new URLSearchParams(useSearchParams()));
  const now = useNow();
  const examples = useMemo(() => (now ? exampleClasses(now) : null), [now]);
  const teaches = useClasses().classes.length > 0;
  const learning = useJoined();

  // The saved classes and the clock arrive right after the first paint.
  if (!examples) return null;

  if (place.at === "learning")
    return <LearningPage {...learning} {...place} samples={examples} teaches={teaches} now={now} />;

  // Pages for mentors that also work before they have a class of their own.
  const isForMentors =
    place.at === "new" ||
    place.at === "library" ||
    place.at === "teach" ||
    place.at === "register" ||
    ("example" in place && place.example);
  if (!teaches && !isForMentors) {
    if (learning.joined.length > 0)
      return (
        <LearningPage {...learning} samples={examples} example={false} teaches={false} now={now} />
      );
    // Until the answer is here, a student would see the wrong page for a moment.
    if (!learning.isKnown && !learning.problem) return <Opening />;
    return <ClassChoice problem={learning.problem} />;
  }
  return <MentorPages place={place} now={now} examples={examples} joined={learning.joined} />;
}
