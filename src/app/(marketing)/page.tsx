/**
 * Homepage ("/").
 *
 * Pages stay thin: they only arrange sections. Each section lives in
 * src/features/marketing/components/home so it can be built on its own.
 *
 * Look: dark and big-type, like the leading prop-firm sites (EquityEdge,
 * FTMO), in the Nacelle font (see .site-public in globals.css). The pictures
 * are real screenshots of the app (public/home), not mock-ups.
 *
 * Rendering (Next.js 16 Cache Components): everything is static and
 * prerendered, except two parts streamed in behind <Suspense>: <LiveQuotesSeed />
 * (real prices for the footer ticker) and the live headlines in <LiveNewsSection />.
 */
import { FreeVsPaid } from "@/features/marketing/components/home/free-vs-paid";
import { Suspense } from "react";
import { LiveQuotesSeed } from "@/features/market/components/live-quotes-seed";
import { HuntShowcase } from "@/features/marketing/components/home/hunt-showcase";
import { LevelsShowcase } from "@/features/marketing/components/home/levels-showcase";
import { ChallengesShowcase } from "@/features/marketing/components/home/challenges-showcase";
import { Hero } from "@/features/marketing/components/home/hero";
import { LiveNewsSection } from "@/features/marketing/components/home/live-news";
import { ProductTour } from "@/features/marketing/components/home/product-tour";
import { WhyJaguar } from "@/features/marketing/components/home/why-jaguar";
import {
  Faq,
  FinalCta,
  ForWho,
  Pricing,
  ReadyPlans,
  Steps,
  TakeProfitParts,
} from "@/features/marketing/components/home/sections";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <LiveQuotesSeed />
      </Suspense>
      <Hero />
      <ForWho />
      <ProductTour />
      <HuntShowcase />
      <TakeProfitParts />
      <LevelsShowcase />
      <ChallengesShowcase />
      <LiveNewsSection />
      <Steps />
      <WhyJaguar />
      <ReadyPlans />
      <FreeVsPaid />
      <Pricing />
      <Faq />
      <FinalCta />
    </>
  );
}
