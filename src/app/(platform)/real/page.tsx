/** Broker journal > Overview (/real): the trading you do at your broker, at a glance. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { AccountScope } from "@/features/real/scope";
import { RealOverview } from "@/features/real/real-overview";

export const metadata: Metadata = { title: "Broker journal" };

export default function RealPage() {
  return (
    <PageBody>
      <AccountScope kind="real">
        <RealOverview />
      </AccountScope>
    </PageBody>
  );
}
