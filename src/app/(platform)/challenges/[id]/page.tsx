/**
 * One challenge account (/challenges/[id]): its goals, balance against the
 * target and the loss lines, each day's result, and the rules. The account
 * lives in the browser, so the page hands the id to the client view
 * (read inside <Suspense>, Next.js 16 Cache Components).
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { ChallengeStatus } from "@/features/challenge/components/challenge-status";

export const metadata: Metadata = { title: "Challenge status" };

export default function ChallengeStatusPage({ params }: PageProps<"/challenges/[id]">) {
  return (
    <PageBody>
      <Suspense fallback={null}>
        <StatusForId params={params} />
      </Suspense>
    </PageBody>
  );
}

async function StatusForId({ params }: { params: PageProps<"/challenges/[id]">["params"] }) {
  const { id } = await params;
  return <ChallengeStatus id={id} />;
}
