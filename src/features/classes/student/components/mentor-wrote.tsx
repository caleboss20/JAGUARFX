"use client";
/**
 * On the student's page: what their mentor wrote on their trades and they haven't answered
 * yet. With nothing to answer it isn't there.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { SOFT_CARD } from "../../shared/components/figures";
import { tradeText } from "../../shared/components/words";
import type { Student } from "../../shared/rules/class-rules";
import { unanswered, type Talk } from "../../shared/server/talk";
import { useTalk } from "../../shared/server/use-talk";
import { ReplyAnswers, ReplyWords } from "../../shared/trade-view/trade-talk";

/** The rest stay on their trades, and come up as these are answered. */
const SHOWN = 3;

export function MentorWrote({
  classId,
  mentorName,
  me,
  sample,
}: {
  classId: string;
  mentorName: string;
  me: Student;
  sample?: Talk;
}) {
  const { talk, problem, answer } = useTalk(classId, sample);
  const waiting = unanswered(talk);
  if (waiting.length === 0) return null;
  return (
    <section className={cn(SOFT_CARD, "p-6")}>
      <h2 className="tabular text-[15px] font-semibold">
        <bdi>{mentorName}</bdi> wrote about {waiting.length === 1 ? "a trade" : "your trades"}
      </h2>
      <ul className="mt-4 space-y-6">
        {waiting.slice(0, SHOWN).map((r) => {
          // A trade that is still running opens on its chart only once it has closed.
          const trade = me.trades.find((t) => t.id === r.trade);
          return (
            <li key={r.id}>
              {trade && (
                <p className="text-muted mb-1 flex flex-wrap items-baseline gap-x-3 text-[13px]">
                  {tradeText(trade)}
                  <Link
                    href={addressOf({
                      at: "learning",
                      classId,
                      tab: "class",
                      trade: trade.id,
                      example: !!sample,
                    })}
                    className="text-foreground font-semibold underline underline-offset-2"
                  >
                    {r.spot ? "See the spot on the chart" : "See the chart"}
                  </Link>
                </p>
              )}
              <ReplyWords reply={r} />
              <ReplyAnswers reply={r} onAnswer={(word) => void answer(r.id, word)} />
            </li>
          );
        })}
      </ul>
      {waiting.length > SHOWN && (
        <p className="text-muted tabular mt-4 text-[13px]">
          {waiting.length - SHOWN} more after these.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-brand-ink mt-3 text-[13px] font-medium">
          {problem}
        </p>
      )}
    </section>
  );
}
