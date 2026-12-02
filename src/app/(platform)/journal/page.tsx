/**
 * Journal page (/journal): the month at a glance (calendar, summary, coach
 * note), then every closed trade, saved automatically with its chart. Click one to replay it, read how it played out, and review it.
 * No visible page header (kept clean on purpose); the h1 is for screen readers.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { JournalView } from "@/features/journal/components/journal-view";

export const metadata: Metadata = { title: "Journal" };

export default function JournalPage() {
  return (
    <PageBody>
      <h1 className="sr-only">Journal</h1>
      <JournalView />
    </PageBody>
  );
}
