/** Broker journal > Reports (/real/reports): your broker trades, sliced every way. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { AccountScope } from "@/features/real/scope";
import { ReportsPage } from "@/features/reports/reports-page";

export const metadata: Metadata = { title: "Broker reports" };

export default function RealReportsRoute() {
  return (
    <PageBody>
      <AccountScope kind="real">
        <ReportsPage />
      </AccountScope>
    </PageBody>
  );
}
