/**
 * The mentor's menu on the pages that cover all their classes: the classes, every
 * student, progress across classes. Inside one class, class-frame.tsx takes its place
 * with that class's own tabs, so there is only ever one row of tabs on screen.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";

type At = "dashboard" | "students" | "progress";
const PLACES: { at: At; label: string }[] = [
  { at: "dashboard", label: "Classes" },
  { at: "students", label: "All students" },
  { at: "progress", label: "Analytics" },
];

export function MentorMenu({ at, example = false }: { at: At; example?: boolean }) {
  return (
    <nav aria-label="Mentor pages" className="border-border overflow-x-auto border-b">
      <ul className="flex gap-7">
        {PLACES.map((p) => (
          <li key={p.at}>
            <Link
              href={addressOf({ at: p.at, example })}
              aria-current={p.at === at ? "page" : undefined}
              className={cn(
                "block border-b-2 pt-1 pb-3 text-[14.5px] font-semibold transition-colors",
                p.at === at
                  ? "border-brand text-foreground"
                  : "text-muted hover:text-foreground border-transparent",
              )}
            >
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
