/**
 * Homepage ("/").
 *
 * Pages stay thin: they only arrange sections. Each section lives in
 * src/features/... so it can be built and tested on its own.
 *
 * Rendering (Next.js 16 Cache Components / Partial Prerendering):
 *   - Static copy and the hero photo are prerendered to HTML at build time.
 *   - <LiveQuotesSeed /> uses a cached fetch to give the browser real prices
 *     right away; it's in <Suspense fallback={null}> so it never blocks the page.
 */
import { Suspense } from "react";
import { LiveQuotesSeed } from "@/features/market/components/live-quotes-seed";
import { Hero } from "@/features/marketing/components/hero";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <LiveQuotesSeed />
      </Suspense>
      <Hero />
    </>
  );
}
