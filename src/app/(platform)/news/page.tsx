/**
 * News page (/news): the economic calendar (with plain-English guides to each
 * report) and the latest crypto and forex headlines.
 */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { NewsPage } from "@/features/news/components/news-page";

export const metadata: Metadata = { title: "News" };

export default function NewsRoute() {
  return (
    <PageBody>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-[34px] leading-tight font-bold tracking-tight">News</h1>
        <p className="text-muted text-[13px]">
          What&apos;s moving the markets, and the big reports coming up that could move your trades.
        </p>
      </div>
      <NewsPage />
    </PageBody>
  );
}
