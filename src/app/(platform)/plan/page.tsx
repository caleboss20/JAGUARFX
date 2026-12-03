/**
 * Plan page (/plan): your trading playbooks and the rules that protect your
 * account. The active plan follows you to the Trade screen.
 * No visible page header (clean, like the journal); the h1 is for screen readers.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { PLAN_SECTION } from "@/config/site";
import { PlanPage } from "@/features/plan/components/plan-page";

export const metadata: Metadata = { title: PLAN_SECTION };

export default function PlanRoute() {
  return (
    <PageBody>
      <h1 className="sr-only">{PLAN_SECTION}</h1>
      <PlanPage />
    </PageBody>
  );
}
