/** Guide (/guide): Jaguar explained simply, for a complete beginner. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { GuidePage } from "@/features/guide/guide-page";

export const metadata: Metadata = { title: "Guide" };

export default function GuideRoute() {
  return (
    <PageBody>
      <GuidePage />
    </PageBody>
  );
}
