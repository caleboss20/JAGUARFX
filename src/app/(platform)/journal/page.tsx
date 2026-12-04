/**
 * Journal page (/journal): the month at a glance (calendar, summary, coach
 * note), then every closed trade, saved automatically with its chart. Click one to replay it, read how it played out, and review it.
 * A short heading on top says what the page is for, in plain words.
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { JournalView } from "@/features/journal/components/journal-view";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Journal" };

export default function JournalPage() {
  return (
    <PageBody>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-tight">Journal</h1>
        <p className="text-muted text-[13px]">
          Every trade you close lands here. Look back, see what worked, and learn from it.
        </p>
      </div>
      {/* Reads ?day=2026-12-03 (links from Notes), only known at request time */}
      <AccountScope kind="practice">
        <Suspense fallback={null}>
          <JournalView />
        </Suspense>
      </AccountScope>
    </PageBody>
  );
}
