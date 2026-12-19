"use client";
/** On the student's Today: corrected charts they haven't opened yet. With none it isn't there. */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { SOFT_CARD } from "../../shared/components/figures";
import { shortDay } from "../../shared/components/words";
import type { FixRow } from "../../shared/fixes/fix";
import { marketName } from "../../shared/rules/class-rules";
import { useFixes } from "../../shared/server/use-fixes";

const SHOWN = 3;

export function NewFixes({
  classId,
  mentorName,
  sample,
}: {
  classId: string;
  mentorName: string;
  sample?: FixRow[];
}) {
  const { rows } = useFixes(classId, sample);
  const fresh = rows.filter((r) => r.seenAt === null);
  if (fresh.length === 0) return null;
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="text-[15px] font-semibold">
        <bdi>{mentorName}</bdi> sent{" "}
        {fresh.length === 1 ? "a corrected chart" : `${fresh.length} corrected charts`}
      </h2>
      <ul className="mt-2 space-y-1">
        {fresh.slice(0, SHOWN).map((r) => (
          <li key={r.id}>
            <Link
              href={addressOf({
                at: "learning",
                classId,
                tab: "class",
                fix: r.id,
                example: !!sample,
              })}
              className="hover:bg-foreground/5 -mx-2 flex items-baseline justify-between gap-4 rounded-xl px-2 py-2"
            >
              <span dir="auto" className="truncate text-[14px] font-medium">
                {r.trade ? `Your ${marketName(r.symbol)} trade, done better` : marketName(r.symbol)}
              </span>
              <span className="text-muted tabular shrink-0 text-[12.5px]">
                {shortDay(r.madeAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
