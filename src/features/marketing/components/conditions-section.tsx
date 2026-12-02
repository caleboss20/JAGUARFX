/**
 * "Practise in real market conditions" section.
 *
 * Inspired by a pattern common on trading sites: as the section scrolls into
 * view, the key numbers COUNT UP from zero and a desktop monitor showing the
 * platform SLIDES IN from the right.
 *
 * - The monitor's slide is scroll-linked (`.slide-in-right` in globals.css):
 *   it moves with the scroll position, so with smooth scrolling it glides in
 *   step with the page and reverses when you scroll back up.
 * - <CountUp> animates each number once, when it becomes visible.
 * - <Container> keeps the left/right edges aligned with the navbar.
 *
 * Every number here is a true product fact (no invented user counts).
 * Layout: stats on the left, monitor on the right (lg+); stacked on phones.
 */
import { Suspense } from "react";
import { CountUp } from "@/components/ui/count-up";
import { Container } from "@/components/layout/container";
import { TerminalMockup, TerminalMockupSkeleton } from "./terminal-mockup";

const STATS = [
  { value: 10000, prefix: "$", label: "Virtual money in your paper account" },
  { value: 0, prefix: "$", label: "Of your real money at risk while you practise" },
  { value: 10, suffix: "+", label: "Crypto markets with live prices today" },
  { value: 24, suffix: "/7", label: "Real-time market data, every day" },
  { value: 30, label: "Days of discipline to earn your Trading License" },
  { value: 100, suffix: "%", label: "Of your trades journaled automatically" },
] as const;

export function ConditionsSection() {
  return (
    <section id="markets" className="scroll-mt-20 overflow-hidden py-24 md:py-32">
      <Container className="grid items-center gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
        {/* ---- Stats ---- */}
        <div>
          <h2 className="font-display max-w-md text-4xl leading-[1.05] font-semibold tracking-[-0.03em] md:text-5xl">
            Practise in real market conditions
          </h2>
          <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-10">
            {STATS.map((stat) => (
              <div key={stat.label}>
                <dt className="sr-only">{stat.label}</dt>
                <dd className="font-display text-4xl font-semibold tracking-tight md:text-5xl">
                  <CountUp
                    value={stat.value}
                    prefix={"prefix" in stat ? stat.prefix : ""}
                    suffix={"suffix" in stat ? stat.suffix : ""}
                  />
                </dd>
                <dd aria-hidden className="text-muted mt-2 max-w-[16rem] text-sm leading-snug">
                  {stat.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* ---- Monitor: slides in from the right, driven by the scroll position ---- */}
        <div className="slide-in-right">
          <Suspense fallback={<TerminalMockupSkeleton />}>
            <TerminalMockup />
          </Suspense>
        </div>
      </Container>
    </section>
  );
}
