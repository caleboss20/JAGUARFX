/**
 * Homepage ("/"). Jaguar presents itself as a charting, analytics and
 * paper-trading platform with risk management built in (the founder, 13 Dec 2026).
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
import { MentorShowcase } from "@/features/marketing/components/home/mentor-showcase";
import { ProductTour } from "@/features/marketing/components/home/product-tour";
import { WhyJaguar } from "@/features/marketing/components/home/why-jaguar";
import { WhatJaguarIs } from "@/features/marketing/components/home/what-jaguar-is";
import type { Metadata } from "next";

// How Jaguar presents itself to search engines and link previews (the founder, 13 Dec 2026).
export const metadata: Metadata = {
  title: { absolute: "Jaguar | Charting, analytics and paper trading with risk management" },
  description:
    "Free pro charts, trading analytics and live paper trading on crypto and forex, with risk management built into every order. Practise before you risk real money.",
};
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
      <WhatJaguarIs />
      <ForWho />
      <ProductTour />
      <MentorShowcase />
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
