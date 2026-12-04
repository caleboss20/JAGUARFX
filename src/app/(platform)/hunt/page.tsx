/**
 * Hunt (/hunt): Jaguar remembers your setups and tells you when the chart
 * plays one out again ("There's prey out there").
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { HuntPage } from "@/features/hunt/components/hunt-page";

export const metadata: Metadata = { title: "Hunt" };

export default function HuntRoute() {
  return (
    <PageBody>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-tight">Hunt</h1>
        <p className="text-muted text-[13px]">
          Patient, like a jaguar. Jaguar watches the chart for your setups and tells you when
          it&apos;s time to pounce.
        </p>
      </div>
      {/* Reads ?match=<id> from the alert's link, only known at request time */}
      <Suspense fallback={null}>
        <HuntPage />
      </Suspense>
    </PageBody>
  );
}
