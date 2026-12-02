/**
 * Closing call to action: one last, quiet push before the footer.
 * A single amber button (the screen's one primary CTA) over a soft amber glow.
 */
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

export function FinalCta() {
  return (
    <section className="pt-8 pb-24 md:pb-32">
      <Container>
        <div className="reveal border-border bg-surface relative isolate overflow-hidden rounded-3xl border px-6 py-16 text-center md:px-12 md:py-24">
          {/* Soft amber glow behind the headline */}
          <div
            aria-hidden
            className="bg-brand/20 absolute top-full left-1/2 -z-10 size-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
          />
          <h2 className="font-display mx-auto max-w-3xl text-4xl leading-[1.05] font-semibold tracking-[-0.03em] md:text-6xl">
            {siteConfig.tagline}
          </h2>
          <p className="text-muted mx-auto mt-5 max-w-lg text-base leading-relaxed md:text-lg">
            Open a free paper account in seconds. Real prices, zero risk.
          </p>
          <ButtonLink
            href="/dashboard"
            className="mt-10 h-12 w-full rounded-full px-7 text-base sm:w-auto"
          >
            Start paper trading
            <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
