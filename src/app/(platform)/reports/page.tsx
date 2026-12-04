/** Reports (/reports): your trading sliced every way, each part said in plain words. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { ReportsPage } from "@/features/reports/reports-page";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsRoute() {
  return (
    <PageBody>
      <ReportsPage />
    </PageBody>
  );
}
