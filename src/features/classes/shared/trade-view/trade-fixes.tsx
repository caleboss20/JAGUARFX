"use client";
/**
 * Beside a trade: its corrected versions. The mentor makes one here and sees who opened those they
 * sent; the student opens theirs to compare. For a student with none, it isn't there.
 */
import { ButtonLink } from "@/components/ui/button";
import Link from "next/link";
import { AskFirst } from "../components/ask-first";
import { shortDay } from "../components/words";
import type { FixRow } from "../fixes/fix";
import { useFixes } from "../server/use-fixes";
import type { Viewer } from "./viewer";

/** Where the mentor makes a new one (class-places.ts). */
export const NEW_FIX = "new";

export function TradeFixes({
  classId,
  tradeId,
  viewer,
  hasDraft,
  hrefOf,
  sample,
}: {
  classId: string;
  tradeId: string;
  viewer: Viewer;
  hasDraft: boolean;
  /** One of them by its id, or NEW_FIX. */
  hrefOf: (fix: string) => string;
  sample?: FixRow[];
}) {
  const { rows, problem, takeBack } = useFixes(classId, sample);
  const mine = rows.filter((r) => r.trade === tradeId);
  const isMentor = viewer === "mentor";
  if (!isMentor && mine.length === 0) return null;
  return (
    <section className="bg-surface-raised rounded-xl p-4">
      <h2 className="text-muted mb-3 text-[11px] font-semibold tracking-wide uppercase">
        Corrected version
      </h2>
      {mine.length === 0 && (
        <p className="text-muted text-[12.5px] leading-relaxed">
          Show them the trade you would have taken, on their own chart.
        </p>
      )}
      <ul className="space-y-3">
        {mine.map((r) => (
          <li key={r.id} className="text-[13px]">
            {isMentor ? (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={hrefOf(r.id)} className="font-semibold underline underline-offset-2">
                    Sent {shortDay(r.madeAt)}
                  </Link>
                  <AskFirst
                    action="Take back"
                    title="Take this corrected version back?"
                    text="Students won't see it any more. Jaguar keeps a copy in case it is reported."
                    yes="Yes, take back"
                    no="Keep it"
                    onYes={() => void takeBack(r.id)}
                  />
                </div>
                <p className="text-muted mt-0.5 text-[12px]">{reachText(r)}</p>
              </>
            ) : (
              <>
                <p className="leading-relaxed">Your mentor made a better version of this trade.</p>
                <ButtonLink href={hrefOf(r.id)} className="mt-2.5 h-9">
                  Compare it with yours
                </ButtonLink>
              </>
            )}
          </li>
        ))}
      </ul>
      {isMentor && (
        <ButtonLink
          href={hrefOf(NEW_FIX)}
          variant={mine.length > 0 ? "secondary" : "primary"}
          className="mt-3 h-9"
        >
          {hasDraft ? "Carry on with your draft" : "Make a corrected version"}
        </ButtonLink>
      )}
      {problem && (
        <p role="alert" className="text-brand-ink mt-2 text-[12.5px] font-medium">
          {problem}
        </p>
      )}
    </section>
  );
}

function reachText({ everyone, reach }: FixRow): string {
  if (!reach) return "";
  const { sentTo, seenBy, questions } = reach;
  const whom = everyone ? "The whole class" : sentTo === 1 ? "1 student" : `${sentTo} students`;
  const asks = questions > 0 ? `, ${questions} with a question` : "";
  return `${whom}. ${seenBy === 0 ? "Not opened yet" : `Opened by ${seenBy}`}${asks}`;
}
