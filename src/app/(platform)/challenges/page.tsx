/**
 * Challenges (/challenges): practise a prop-firm challenge with the firm's
 * exact rules (see features/challenge). Saved in this browser.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { ChallengesPage } from "@/features/challenge/components/challenges-page";

export const metadata: Metadata = { title: "Challenges" };

export default function ChallengesRoute() {
  return (
    <PageBody>
      <ChallengesPage />
    </PageBody>
  );
}
