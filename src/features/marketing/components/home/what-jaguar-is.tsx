/**
 * Right under the hero: what Jaguar is, in four plain parts. Charting,
 * analytics and paper trading, held together by risk management. This is how
 * Jaguar presents itself to the world (the founder, 13 Dec 2026).
 *
 * Marketing rules: plain text on the page, no icon tiles, no coloured cards,
 * no boxes; a hairline above each part is the only line. Every claim here is
 * something the app does today (see docs/TRADINGVIEW_PLANS_COMPARISON.md).
 * Server Component, no JavaScript.
 */
import { Container } from "@/components/layout/container";
import { SectionHeading } from "./parts";

const PARTS = [
  {
    name: "Charting",
    title: "Charts you'd pay for elsewhere",
    text: "Up to 16 live charts on one screen, custom timeframes down to 1 second for crypto, the indicators traders use, every drawing tool, and bar replay. Free.",
  },
  {
    name: "Analytics",
    title: "See what's actually working",
    text: "Every trade journaled with its chart. Your win rate, average R and best setups, and two backtesters to prove a strategy before you trade it.",
  },
  {
    name: "Paper trading",
    title: "Live prices, virtual money",
    text: "Crypto, forex and gold at real prices, with real fills, spreads, stops and targets. Practise a prop-firm challenge free; any fee is paid to the firm, not to Jaguar.",
  },
  {
    name: "Risk management",
    title: "Built into every order",
    text: "Your size comes from what you're willing to lose. Daily loss and trade limits, a stop on every trade, and a plan checklist before you click. You set them; Jaguar advises, never forces.",
  },
] as const;

export function WhatJaguarIs() {
  return (
    <section id="what-jaguar-is" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Most platforms give you charts, or a practice account. Jaguar gives you both, and the habit that keeps traders in the game: managing risk.">
          One platform. <span className="dim">Chart, analyse, practise, protect.</span>
        </SectionHeading>
        <div className="mx-auto mt-14 grid max-w-6xl gap-x-10 gap-y-12 md:grid-cols-2 xl:grid-cols-4">
          {PARTS.map((p) => (
            <div key={p.name} className="border-foreground/[0.12] border-t pt-6">
              <p className="text-brand-ink text-[13px] font-semibold tracking-wide uppercase">
                {p.name}
              </p>
              <h3 className="mt-3 text-[22px] leading-tight font-semibold tracking-tight">
                {p.title}
              </h3>
              <p className="text-muted mt-3 text-[15px] leading-relaxed">{p.text}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
