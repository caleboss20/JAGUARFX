/**
 * The mentor's own menu, the same on every mentor page, so each place is one
 * click away from any other. A single class and its settings belong to the
 * dashboard. The line below it (class-trail.tsx) says where in that place you are.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";

type At = "dashboard" | "students" | "progress" | "library";
const PLACES: { at: At; label: string }[] = [
  { at: "dashboard", label: "Dashboard" },
  { at: "students", label: "Students" },
  { at: "progress", label: "Progress" },
  { at: "library", label: "Library" },
];

export function MentorMenu({ at, example = false }: { at: At; example?: boolean }) {
  // The made-up classes have no library of their own.
  const places = PLACES.filter((p) => !(example && p.at === "library"));
  return (
    <nav aria-label="Mentor pages" className="border-border overflow-x-auto border-b">
      <ul className="flex gap-7">
        {places.map((p) => (
          <li key={p.at}>
            <Link
              href={addressOf(p.at === "library" ? { at: p.at } : { at: p.at, example })}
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
