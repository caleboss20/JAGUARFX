/** Broker journal > Trades (/real/journal): the trades you made at your broker, day by day. */
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { JournalView } from "@/features/journal/components/journal-view";
import { AccountScope, RealAccountPicker } from "@/features/real/scope";

export const metadata: Metadata = { title: "Broker trades" };

export default function RealJournalPage() {
  return (
    <PageBody>
      <AccountScope kind="real">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-[20px] font-semibold tracking-tight">Your broker trades</h1>
          <p className="text-muted text-[13px]">
            The trades you made at your broker, day by day. Open one to replay it and review it.
          </p>
          <div className="ml-auto self-center">
            <RealAccountPicker />
          </div>
        </div>
        <Suspense fallback={null}>
          <JournalView />
        </Suspense>
      </AccountScope>
    </PageBody>
  );
}
