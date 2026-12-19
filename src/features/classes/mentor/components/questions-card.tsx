"use client";
/**
 * On the mentor's Today tab: students who pressed "I have a question" under a reply.
 * Writing on that trade again takes it off the list (openQuestions in talk.ts). With no
 * questions it isn't there.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { Face } from "../../shared/components/face";
import { FLAT_CARD } from "../../shared/components/figures";
import { tradeText } from "../../shared/components/words";
import type { Student } from "../../shared/rules/class-rules";
import { openQuestions, type Talk } from "../../shared/server/talk";
import { useTalk } from "../../shared/server/use-talk";

/** Enough for one sitting; answering one brings up the next. */
const SHOWN = 6;

export function QuestionsCard({
  classId,
  students,
  sample,
}: {
  classId: string;
  students: Student[];
  sample?: Talk;
}) {
  const { talk } = useTalk(classId, sample);
  const asked = openQuestions(talk).flatMap((reply) => {
    for (const student of students) {
      const trade = [...student.trades, ...(student.open ?? [])].find((t) => t.id === reply.trade);
      if (trade) return [{ reply, student, trade }];
    }
    return []; // the student left, or their trades are still loading
  });
  if (asked.length === 0) return null;
  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="tabular text-[17px] font-semibold">
        {asked.length} {asked.length === 1 ? "question" : "questions"} about what you wrote
      </h2>
      <ul className="mt-3 space-y-1">
        {asked.slice(0, SHOWN).map(({ reply, student, trade }) => (
          <li key={reply.id}>
            <Link
              href={addressOf({
                at: "trade",
                classId,
                student: student.id,
                trade: trade.id,
                example: !!sample,
              })}
              className="hover:bg-foreground/5 -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5"
            >
              <Face student={student} />
              <span className="min-w-0">
                <bdi className="block truncate text-[14px] font-semibold">{student.name}</bdi>
                <span className="text-muted block truncate text-[12.5px]">
                  {tradeText(trade)}. You wrote: <bdi>{reply.words.split("\n")[0]}</bdi>
                </span>
              </span>
              <span className="ml-auto shrink-0 text-[12.5px] font-semibold underline underline-offset-2">
                Open
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
