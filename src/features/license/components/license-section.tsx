/**
 * "Earn your license" section: Jaguar's signature idea in three steps.
 *
 *   1. Practise  -> live paper account
 *   2. Prove     -> discipline rules ticking off, 30-day streak
 *   3. Go live   -> the Trading License card gets stamped
 *
 * Design references: FTMO's "How it works" (three tall connected cards with
 * a real product visual at the bottom of each), a glowing step connector
 * line (PhishAI concept on Dribbble), and Apple Card's minimal metal card.
 *
 * Motion (all scroll-driven, pure CSS, see "Trading License section" in
 * globals.css): as you scroll through the section, the amber connector line
 * draws itself, each step node lights up when the line reaches it, the rules
 * tick off, the streak bar fills, and finally the LICENSED stamp lands.
 * Scroll back up and it all rewinds.
 *
 * Layout: three columns with arrows between them on desktop; stacked cards
 * (step number inside each card) on phones and tablets.
 */
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { cn } from "@/lib/utils";
import { LicenseCard } from "./license-card";
import { PaperAccountPreview } from "./paper-account-preview";
import { RulesChecklist } from "./rules-checklist";

const STEPS = [
  {
    kicker: "Practise",
    title: "Trade on paper",
    text: "$10,000 in virtual money and real, live prices. Learn without losing a cent.",
    visual: <PaperAccountPreview />,
    lightUp: "cover 18% cover 22%",
  },
  {
    kicker: "Prove",
    title: "Show 30 days of discipline",
    text: "Guardrails track every rule automatically. Break one and your streak starts over.",
    visual: <RulesChecklist />,
    lightUp: "cover 30% cover 34%",
  },
  {
    kicker: "Go live",
    title: "Unlock your Trading License",
    text: "Connect your own broker and trade for real, with your guardrails still on.",
    visual: <LicenseCard />,
    lightUp: "cover 42% cover 46%",
  },
] as const;

export function LicenseSection() {
  return (
    <section id="license" className="license-timeline py-24 md:py-32">
      <Container>
        {/* ---- Heading ---- */}
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-brand-ink text-sm font-semibold tracking-[0.2em] uppercase">
            The Jaguar way
          </p>
          <h2 className="font-display mt-4 text-4xl leading-[1.05] font-semibold tracking-[-0.03em] md:text-6xl">
            Earn your license before you risk real money
          </h2>
          <p className="text-muted mx-auto mt-5 max-w-xl text-base leading-relaxed md:text-lg">
            Every Jaguar trader starts on paper. Prove 30 days of discipline, and live trading
            unlocks.
          </p>
        </div>

        {/* ---- Connector line + step nodes (desktop) ---- */}
        <div className="relative mt-16 hidden grid-cols-3 lg:grid" aria-hidden>
          {/* Track (dim) from the first node's centre to the last node's centre */}
          <div className="bg-foreground/10 absolute top-1/2 right-[16.67%] left-[16.67%] h-px -translate-y-1/2" />
          {/* Amber line that draws itself across the track */}
          <div
            className="draw-line-x bg-brand absolute top-1/2 right-[16.67%] left-[16.67%] h-[2px] -translate-y-1/2 shadow-[0_0_12px_rgb(255_163_26/0.6)]"
            style={{ animationRange: "cover 18% cover 46%" }}
          />
          {STEPS.map((step, i) => (
            <div key={step.kicker} className="flex justify-center">
              <StepNode number={i + 1} range={step.lightUp} />
            </div>
          ))}
        </div>

        {/* ---- Step cards ---- */}
        <ol className="mt-12 grid gap-6 lg:mt-10 lg:grid-cols-3 lg:gap-8">
          {STEPS.map((step, i) => (
            <li
              key={step.kicker}
              className="border-border bg-surface relative flex flex-col rounded-2xl border p-6 md:p-8"
            >
              {/* Round arrow between cards, like a flow (desktop) */}
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className="border-border bg-surface-raised text-muted absolute top-1/2 -right-[2.25rem] z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border lg:grid"
                >
                  <ArrowRight className="size-4" />
                </span>
              )}

              <div className="flex items-center gap-3">
                {/* On phones/tablets the step number lives inside the card */}
                <span className="lg:hidden">
                  <StepNode number={i + 1} range={step.lightUp} small />
                </span>
                <p className="text-brand-ink text-xs font-semibold tracking-[0.2em] uppercase">
                  Step {i + 1} · {step.kicker}
                </p>
              </div>
              <h3 className="font-display mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
                {step.title}
              </h3>
              <p className="text-muted mt-3 leading-relaxed">{step.text}</p>

              <div className="mt-8 lg:mt-auto lg:pt-8">{step.visual}</div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/** Numbered circle. Finished look = glowing amber; `.light-up` adds the dim "before" state. */
function StepNode({ number, range, small }: { number: number; range: string; small?: boolean }) {
  return (
    <span
      className={cn(
        "light-up bg-brand border-brand text-brand-foreground grid place-items-center rounded-full border font-semibold shadow-[0_0_24px_rgb(255_163_26/0.5)]",
        small ? "size-8 text-sm" : "size-12 text-lg",
      )}
      style={{ animationRange: range }}
    >
      {number}
    </span>
  );
}
