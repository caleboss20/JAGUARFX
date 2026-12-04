/**
 * One trade in the journal (/journal/[id]): its numbers, its chart (captured
 * at entry and replayable), Jaguar's read of how it played out, and your review.
 *
 * The trade lives in the browser (paper account), so the page itself is a thin
 * Server Component that hands the id to the client view. The id is only known
 * at request time, so it's read inside <Suspense> (Next.js 16 Cache Components).
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { TradeReview } from "@/features/journal/components/trade-review";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Trade review" };

export default function TradeReviewPage({ params }: PageProps<"/journal/[id]">) {
  return (
    <Suspense fallback={null}>
      <TradeReviewForId params={params} />
    </Suspense>
  );
}

async function TradeReviewForId({ params }: { params: PageProps<"/journal/[id]">["params"] }) {
  const { id } = await params;
  return (
    <AccountScope kind="practice">
      <TradeReview id={id} />
    </AccountScope>
  );
}
