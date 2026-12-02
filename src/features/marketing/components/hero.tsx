/**
 * Homepage hero, in two beats (like TradingView's "Look first / Then leap."):
 *
 *   BEAT 1 (the first screen): just the jaguar, the live price strip and one
 *   giant headline. No buttons, no clutter. A small "Scroll" cue invites the
 *   visitor down. It still feels alive:
 *     - a cursor "flashlight" + parallax on the photo (<HeroSpotlight />)
 *     - floating live price cards with sparklines (<LivePriceCard />)
 *     - prices flashing green/red in the ticker, a light sweep on the headline
 *
 *   BEAT 2 (after scrolling): the pitch, the call-to-action buttons and the
 *   glass feature cards, which fade up as they enter the screen.
 *
 * Server Component: everything here is HTML + CSS. All motion is pure CSS
 * (`animate-*` tokens and the `.reveal` scroll animation in globals.css),
 * so the hero ships no JavaScript of its own, and motion switches off for
 * users who enable "reduce motion".
 *
 * Composition: the photo is anchored to the bottom (object-position y 100%) on
 * md+, which keeps the jaguar's eyes well above the headline.
 *
 * The navbar is `fixed` and transparent over this section (see SiteHeader),
 * so the section starts at the very top of the page and pads itself by 4rem.
 *
 * Photo: Marc Nesen on Pexels (free license), see README > Credits.
 */
import Image from "next/image";
import { ArrowRight, BadgeCheck, ChevronDown, Gauge, NotebookPen, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { LivePriceCard } from "@/features/market/components/live-price-card";
import heroJaguar from "@/assets/images/hero-jaguar.jpg";
import { HeroSpotlight } from "./hero-spotlight";

const FEATURES = [
  { icon: ShieldCheck, title: "Guardrails", text: "Stops revenge trades before they happen" },
  { icon: BadgeCheck, title: "Trading License", text: "Earn live trading on paper first" },
  { icon: Gauge, title: "Tilt Meter", text: "Spots emotional trading in real time" },
  { icon: NotebookPen, title: "Auto Journal", text: "Every trade logged, nothing typed" },
] as const;

export function Hero({ ticker }: { ticker: React.ReactNode }) {
  return (
    <>
      {/* ================= BEAT 1: the first screen ================= */}
      <section className="relative isolate flex min-h-svh flex-col overflow-hidden">
        {/* Photo with cursor flashlight + parallax (client), then static color grading */}
        <HeroSpotlight>
          <Image
            src={heroJaguar}
            alt=""
            fill
            preload // largest element on screen (LCP), so load it first
            placeholder="blur" // tiny blurred preview while the full image loads
            sizes="100vw"
            className="animate-ken-burns object-cover object-[35%_40%] brightness-[0.65] saturate-[0.6] md:object-[40%_100%]"
          />
        </HeroSpotlight>
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          {/* Fade into the page background at the bottom (also makes the headline readable) */}
          <div className="via-background/50 to-background absolute inset-0 bg-gradient-to-b from-transparent from-40% via-75%" />
          {/* Vignette: darkens the corners and edges */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(10_10_11/0.85)_100%)]" />
          {/* Darker top so the transparent navbar stays readable */}
          <div className="from-background/80 absolute inset-x-0 top-0 h-40 bg-gradient-to-b to-transparent" />
        </div>

        {/* Floating live price cards (large screens only). Outer div bobs, the card fades in. */}
        <div className="animate-float absolute top-[30%] right-[6%] hidden [animation-delay:-2s] lg:block">
          <LivePriceCard symbol="BTCUSDT" label="BTC/USD" />
        </div>
        <div className="animate-float absolute top-[46%] left-[5%] hidden lg:block">
          <LivePriceCard symbol="ETHUSDT" label="ETH/USD" />
        </div>

        {/* Live price strip, directly under the fixed 4rem navbar */}
        <div id="markets" aria-label="Live market prices" className="pt-16">
          <div className="border-y border-white/10 bg-black/30 backdrop-blur-md">{ticker}</div>
        </div>

        {/* The headline, pinned to the bottom of the first screen.
            Each line slides up from behind a mask (overflow-hidden + animate-rise). */}
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-end px-4 pb-28 text-center md:px-6 md:pb-32">
          <h1 className="font-display text-[clamp(3.25rem,10.5vw,10rem)] leading-[0.92] font-semibold tracking-[-0.045em]">
            <span className="block overflow-hidden pb-[0.06em]">
              <span className="animate-rise block">Wait like a jaguar.</span>
            </span>
            <span className="block overflow-hidden pb-[0.06em]">
              <span className="animate-rise block [animation-delay:150ms]">
                {/* Lime text with a bright band of light sweeping across it */}
                <span className="animate-text-shine bg-[linear-gradient(110deg,var(--color-brand)_40%,#f6ffd6_50%,var(--color-brand)_60%)] [background-size:250%_100%] bg-clip-text text-transparent">
                  Trade like one.
                </span>
              </span>
            </span>
          </h1>
        </div>

        {/* Scroll cue */}
        <a
          href="#get-started"
          className="animate-fade-up text-foreground/60 hover:text-foreground absolute inset-x-0 bottom-6 mx-auto flex w-fit flex-col items-center gap-1 text-[11px] font-medium tracking-[0.2em] uppercase [animation-delay:900ms]"
        >
          Scroll
          <ChevronDown className="animate-nudge size-4" />
        </a>
      </section>

      {/* ================= BEAT 2: revealed on scroll ================= */}
      <section
        id="get-started"
        className="mx-auto flex max-w-7xl scroll-mt-20 flex-col items-center px-4 pt-12 pb-24 text-center md:px-6 md:pt-16 md:pb-32"
      >
        <p className="reveal text-foreground/60 max-w-3xl text-2xl leading-snug font-medium tracking-tight md:text-4xl">
          Practise on paper with real prices. Guardrails stop your worst habits.{" "}
          <span className="text-foreground">Go live only when you&apos;ve earned it.</span>
        </p>

        {/* Full-width stacked buttons on phones, side by side from sm up */}
        <div className="reveal mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href="/dashboard" className="h-12 rounded-full px-7 text-base">
            Start paper trading
            <ArrowRight className="size-4" />
          </ButtonLink>
          <ButtonLink
            href="/#features"
            variant="secondary"
            className="glass h-12 rounded-full px-7 text-base hover:bg-white/10"
          >
            See how it works
          </ButtonLink>
        </div>

        {/* Glass feature cards: 2 columns on phones, 4 on desktop */}
        <ul className="mt-16 grid w-full max-w-5xl grid-cols-2 gap-3 text-left md:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="glass reveal relative overflow-hidden rounded-lg p-4">
              {/* Light sweep that passes over each card, offset per card */}
              <span
                aria-hidden
                className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                style={{ animationDelay: `${i * 1.2}s` }}
              />
              <Icon className="text-brand size-5" />
              <p className="mt-3 text-sm font-semibold">{title}</p>
              <p className="text-foreground/60 mt-1 text-xs leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
