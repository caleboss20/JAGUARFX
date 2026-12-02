/**
 * Homepage ("/").
 *
 * Rendering strategy (Next.js 16 Cache Components / Partial Prerendering):
 *   - The hero is plain static content -> prerendered to HTML at build time.
 *   - <MarketTicker /> uses a cached fetch ('use cache' + cacheLife('minutes')),
 *     so its prices are also baked into the prerendered page and refreshed
 *     in the background.
 *   - <Suspense> gives a skeleton fallback if the ticker ever has to be
 *     fetched at request time (e.g. after its cache expires).
 *
 * NOTE: This is a placeholder hero to prove the setup works.
 * The real homepage design is the next milestone.
 */
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";
import { MarketTicker, MarketTickerSkeleton } from "@/features/market/components/market-ticker";

export default function HomePage() {
  return (
    <>
      {/* Live market strip, directly under the navbar */}
      <section id="markets" className="border-border border-b">
        <Suspense fallback={<MarketTickerSkeleton />}>
          <MarketTicker />
        </Suspense>
      </section>

      {/* Hero */}
      <section className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-24 md:py-36">
        <p className="text-brand text-sm font-medium tracking-widest uppercase">
          Paper trade · Journal · Get licensed
        </p>
        <h1 className="max-w-4xl text-5xl font-semibold tracking-tight md:text-7xl">
          {siteConfig.tagline}
        </h1>
        <p className="text-muted max-w-xl text-lg">{siteConfig.description}</p>
        <div className="flex gap-3">
          <ButtonLink href="/dashboard">Start paper trading</ButtonLink>
          <ButtonLink href="/#features" variant="secondary">
            See how it works
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
