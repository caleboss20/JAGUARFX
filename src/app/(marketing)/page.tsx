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
 *   - The terminal preview in <ConditionsSection /> uses cached real candles,
 *     with a skeleton (Suspense) if they must be fetched at request time.
 */
import { Suspense } from "react";
import { LicenseSection } from "@/features/license/components/license-section";
import { LiveQuotesSeed } from "@/features/market/components/live-quotes-seed";
import { ConditionsSection } from "@/features/marketing/components/conditions-section";
import { FeaturesSection } from "@/features/marketing/components/features-section";
import { FinalCta } from "@/features/marketing/components/final-cta";
import { Hero } from "@/features/marketing/components/hero";
import { PricingSection } from "@/features/marketing/components/pricing-section";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <LiveQuotesSeed />
      </Suspense>
      <Hero />
      <ConditionsSection />
      <LicenseSection />
      <FeaturesSection />
      <PricingSection />
      <FinalCta />
    </>
  );
}
