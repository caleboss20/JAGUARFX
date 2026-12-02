/**
 * "Pricing" section: two plans that mirror the Trading License journey.
 *
 *   Paper  - free: everything you need to practise and earn the license.
 *   Live   - unlocks with the license; price not announced yet.
 *
 * PRODUCT DECISION: the Live price is deliberately "Coming soon" until
 * it's decided. Update `PLANS` below when it is.
 *
 * Layout: stacked on phones, side by side from md up. The Paper plan is the
 * highlighted one (the only amber CTA in the section).
 */
import { Check, Lock } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PLANS = [
  {
    name: "Paper",
    price: "Free",
    note: "No card needed",
    description: "Everything you need to practise and earn your license.",
    features: [
      "$10,000 virtual account with live prices",
      "Guardrails: loss limits, max trades, session hours",
      "Auto Journal and performance stats",
      "Tilt Meter",
      "Trading License progress",
    ],
    cta: { label: "Start paper trading", href: "/dashboard" },
    highlighted: true,
  },
  {
    name: "Live",
    price: "Coming soon",
    note: "Unlocks with your Trading License",
    description: "Trade your own broker account, with your guardrails still on.",
    features: [
      "Everything in Paper",
      "Connect your own broker",
      "Guardrails on real orders",
      "What If Replay",
      "Prop Challenge simulator",
    ],
    cta: { label: "Earn your license first", href: "/#license" },
    highlighted: false,
  },
] as const;

export function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-20 py-24 md:py-32">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-brand-ink text-sm font-semibold tracking-[0.2em] uppercase">Pricing</p>
          <h2 className="font-display mt-4 text-4xl leading-[1.05] font-semibold tracking-[-0.03em] md:text-6xl">
            Practising is free
          </h2>
          <p className="text-muted mx-auto mt-5 max-w-xl text-base leading-relaxed md:text-lg">
            Pay only when you&apos;ve proven you&apos;re ready to trade for real.
          </p>
        </div>

        <ul className="mx-auto mt-14 grid max-w-4xl gap-5 md:grid-cols-2">
          {PLANS.map((plan) => (
            <li
              key={plan.name}
              className={cn(
                "reveal bg-surface flex flex-col rounded-2xl border p-6 md:p-8",
                plan.highlighted
                  ? "border-brand/50 shadow-[0_0_60px_-20px_rgb(255_163_26/0.35)]"
                  : "border-border",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-2xl font-semibold tracking-tight">{plan.name}</h3>
                {!plan.highlighted && (
                  <span className="text-muted bg-surface-raised flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs">
                    <Lock className="size-3" /> Licensed traders
                  </span>
                )}
              </div>
              <p className="font-display mt-6 text-4xl font-semibold tracking-tight md:text-5xl">
                {plan.price}
              </p>
              <p className="text-muted mt-2 text-sm">{plan.note}</p>
              <p className="mt-6 leading-relaxed">{plan.description}</p>

              <ul className="mt-6 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-3 text-sm leading-snug">
                    <Check
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        plan.highlighted ? "text-brand-ink" : "text-muted",
                      )}
                    />
                    {f}
                  </li>
                ))}
              </ul>

              {/* mt-auto pins the button to the card's bottom when cards share a row */}
              <div className="mt-auto pt-8">
                <ButtonLink
                  href={plan.cta.href}
                  variant={plan.highlighted ? "primary" : "secondary"}
                  className="h-12 w-full rounded-full text-base"
                >
                  {plan.cta.label}
                </ButtonLink>
              </div>
            </li>
          ))}
        </ul>

        <p className="text-muted mx-auto mt-8 max-w-xl text-center text-sm">
          Jaguar is software, not a broker. Your money always stays with your licensed broker.
        </p>
      </Container>
    </section>
  );
}
