/**
 * For a mentor who is also somebody's student: the classes they joined, above
 * their own dashboard, each opening its student page. Nothing shows when there
 * are none. Someone who only joined classes gets the student page itself
 * (student-home.tsx).
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import type { JoinedClass } from "../../shared/server/joining";
import { FLAT_CARD } from "../../shared/components/figures";

export function JoinedClasses({ joined }: { joined: JoinedClass[] }) {
  if (joined.length === 0) return null;
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="text-[17px] font-semibold">Classes you joined</h2>
      <ul className="divide-border divide-y">
        {joined.map(({ id, status, settings }) => (
          <li key={id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p dir="auto" className="truncate text-[14px] font-semibold">
                {settings.name}
              </p>
              <p className="text-muted text-[12.5px]">
                with <bdi>{settings.mentorName}</bdi>.{" "}
                {status === "waiting" ? "Waiting for your mentor to let you in." : "You're in."}
              </p>
            </div>
            <Link
              href={addressOf({ at: "learning", classId: id, example: false })}
              aria-label={`Open ${settings.name}`}
              className="text-[13px] font-semibold underline underline-offset-2"
            >
              Open
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
