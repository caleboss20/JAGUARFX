/**
 * Dashboard page (/dashboard): the Jaguar Score, key numbers, balance curve,
 * today's guardrails, rule breaks and recent trades. The view is a client
 * component because everything it shows lives in this browser (localStorage).
 */
import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageBody>
      <PageHeader
        title="Dashboard"
        description="How you trade, not only what you made: your Jaguar Score, today's guardrails and your results."
      />
      <div className="mt-6">
        <AccountScope kind="practice">
          <DashboardView />
        </AccountScope>
      </div>
    </PageBody>
  );
}
