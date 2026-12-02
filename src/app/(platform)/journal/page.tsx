/**
 * Journal page (/journal). Placeholder: built in a later milestone.
 * Server Component by default; add "use client" only to interactive child components.
 */
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Journal" };

export default function JournalPage() {
  return (
    <PageHeader title="Journal" description="Every trade, with notes, emotions and screenshots." />
  );
}
