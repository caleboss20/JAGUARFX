/** Reports (/reports): your trading sliced every way, each part said in plain words. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { ReportsPage } from "@/features/reports/reports-page";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsRoute() {
  return (
    <PageBody>
      <AccountScope kind="practice">
        <ReportsPage />
      </AccountScope>
    </PageBody>
  );
}
