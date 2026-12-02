/**
 * Performance page (/performance). Placeholder: built in a later milestone.
 * Server Component by default; add "use client" only to interactive child components.
 */
import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Performance" };

export default function PerformancePage() {
  return (
    <PageBody>
      <PageHeader title="Performance" description="Win rate, P&L, equity curve and calendar." />
    </PageBody>
  );
}
