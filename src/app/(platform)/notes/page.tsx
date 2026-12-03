/**
 * Notes page (/notes): your trading notebook, with templates (prep, trade
 * idea, lesson, weekly and monthly reviews filled in from your journal).
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { NotesPage } from "@/features/notes/components/notes-page";

export const metadata: Metadata = { title: "Notes" };

export default function NotesRoute() {
  return (
    <PageBody>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-tight">Notes</h1>
        <p className="text-muted text-[13px]">
          Think before you trade, and write down what you learn so you don&apos;t repeat it.
        </p>
      </div>
      {/* Reads ?note=<id> from the link, only known at request time */}
      <Suspense fallback={null}>
        <NotesPage />
      </Suspense>
    </PageBody>
  );
}
