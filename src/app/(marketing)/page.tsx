/**
 * Homepage ("/").
 *
 * Pages stay thin: they only arrange sections. Each section lives in
 * src/features/... so it can be built and tested on its own.
 *
 * Rendering (Next.js 16 Cache Components / Partial Prerendering):
 *   - Static copy and the hero photo are prerendered to HTML at build time.
 *   - The price strip uses a cached fetch, so real prices are included in the
 *     prerendered HTML and refreshed in the background, then go live in the browser.
 *   - <Suspense> shows a skeleton if prices must be fetched at request time.
 */
import { Suspense } from "react";
import { MarketTicker, MarketTickerSkeleton } from "@/features/market/components/market-ticker";
import { Hero } from "@/features/marketing/components/hero";

export default function HomePage() {
  return (
    <Hero
      ticker={
        <Suspense fallback={<MarketTickerSkeleton />}>
          <MarketTicker />
        </Suspense>
      }
    />
  );
}
