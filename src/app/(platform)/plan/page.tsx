/**
 * Plan page (/plan): your trading playbooks and the rules that protect your
 * account. The active plan follows you to the Trade screen.
 * A short heading on top says what the page is for, in plain words.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { PLAN_SECTION } from "@/config/site";
import { PlanPage } from "@/features/plan/components/plan-page";

export const metadata: Metadata = { title: PLAN_SECTION };

export default function PlanRoute() {
  return (
    <PageBody>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[20px] font-semibold tracking-tight">{PLAN_SECTION}</h1>
        <p className="text-muted text-[13px]">
          Write down how you trade: where you look, what must be true before you enter, and how much
          you can lose.
        </p>
      </div>
      <PlanPage />
    </PageBody>
  );
}
