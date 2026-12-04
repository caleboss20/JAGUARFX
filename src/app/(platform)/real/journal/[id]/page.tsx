/** Broker journal > one trade (/real/journal/[id]): numbers, replay and review. */
import type { Metadata } from "next";
import { Suspense } from "react";
import { TradeReview } from "@/features/journal/components/trade-review";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Broker trade review" };

export default function RealTradeReviewPage({ params }: PageProps<"/real/journal/[id]">) {
  return (
    <Suspense fallback={null}>
      <ForId params={params} />
    </Suspense>
  );
}

async function ForId({ params }: { params: PageProps<"/real/journal/[id]">["params"] }) {
  const { id } = await params;
  return (
    <AccountScope kind="real">
      <TradeReview id={id} />
    </AccountScope>
  );
}
