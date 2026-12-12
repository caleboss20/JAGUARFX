"use client";
/**
 * Dashboard card "Your review rhythm": daily, weekly, monthly, quarterly and
 * yearly reviews, each done, due now or later (review-rhythm.ts). "Start"
 * opens a new note from that review's template, already filled in with the
 * period's numbers, in Notes. A reminder, never a lock.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { usePaperAccount } from "@/features/trade/paper-engine";
import { useReviews } from "@/features/journal/journal-store";
import { createNote, useNotes } from "../notes-store";
import { fromTemplate } from "../note-templates";
import { plainToHtml } from "../note-format";
import { RHYTHMS, rhythmStatus, type RhythmKind } from "../review-rhythm";

/** Read the clock only when a button is pressed (keeps rendering pure). */
const currentTime = () => Date.now();

export function ReviewRhythmCard() {
  const now = useNow();
  const notes = useNotes();
  const { closed } = usePaperAccount();
  const reviews = useReviews();
  const router = useRouter();
  if (!now) return null;
  const closedAt = closed.map((t) => t.closedAt);

  const start = (kind: RhythmKind) => {
    const n = fromTemplate(
      kind,
      currentTime(),
      closed,
      reviews,
      (s) => marketInfo(s)?.displayName ?? s,
    );
    const id = createNote({ ...n, body: plainToHtml(n.body) });
    router.push(`/notes?note=${encodeURIComponent(id)}`);
  };

  return (
    <section className="border-border bg-surface rounded-xl border p-5">
      <h2 className="text-[15px] font-semibold">Your review rhythm</h2>
      <p className="text-muted mt-0.5 text-[12px]">
        Record daily, review weekly, reflect monthly, refine your edge every three months, check
        your goals every year. Each note starts filled in with your numbers.
      </p>
      <ul className="divide-border mt-3 divide-y">
        {RHYTHMS.map((r) => {
          const status = rhythmStatus(r.kind, notes, closedAt, now);
          return (
            <li key={r.kind} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{r.name}</p>
                <p className="text-muted truncate text-[11.5px]">{r.hint}</p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  status === "done" && "bg-foreground/[0.06] text-muted",
                  status === "due" && "bg-brand text-white",
                  status === "later" && "text-muted",
                )}
              >
                {status === "done" ? "Done" : status === "due" ? "Due now" : "Later"}
              </span>
              {status === "done" ? (
                <Link
                  href="/notes"
                  className="text-muted hover:text-foreground w-14 text-right text-[12px] font-medium"
                >
                  Open
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => start(r.kind)}
                  className="hover:text-foreground text-brand-ink w-14 text-right text-[12px] font-semibold"
                >
                  Start
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
