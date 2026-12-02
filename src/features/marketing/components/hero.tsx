/**
 * Homepage hero, in two beats (like TradingView's "Look first / Then leap."):
 *
 *   BEAT 1 (the first screen): just the jaguar and one giant, centered headline.
 *   No buttons, no clutter. It still feels alive:
 *     - a cursor "flashlight" + parallax on the photo (<HeroSpotlight />)
 *     - a light sweep across "Trade like one."
 *     - candlesticks as full stops: red (bearish) after "Wait like a jaguar",
 *       green (bullish) after "Trade like one" (<HeadlineCandle />)
 *
 *   SCROLLING (3D): as the visitor scrolls away from beat 1, the headline
 *   tilts back and sinks into the screen and the photo zooms toward them.
 *   Then beat 2 rises up out of depth.
 *
 *   BEAT 2: the pitch, the call-to-action buttons and the glass feature cards.
 *
 * Server Component: everything here is HTML + CSS. All motion is pure CSS
 * (`animate-*` and the scroll-driven `.scroll-*` / `.reveal-3d` classes in
 * globals.css), so the hero ships no JavaScript of its own.
 *
 * The navbar is `fixed` and transparent over this section (see SiteHeader).
 *
 * Photo: Marc Nesen on Pexels (free license), see README > Credits.
 */
import Image from "next/image";
import { ArrowRight, BadgeCheck, ChevronDown, Gauge, NotebookPen, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import heroJaguar from "@/assets/images/hero-jaguar.jpg";
import { HeadlineCandle } from "./headline-candle";
import { HeroSpotlight } from "./hero-spotlight";

const FEATURES = [
  { icon: ShieldCheck, title: "Guardrails", text: "Stops revenge trades before they happen" },
  { icon: BadgeCheck, title: "Trading License", text: "Earn live trading on paper first" },
  { icon: Gauge, title: "Tilt Meter", text: "Spots emotional trading in real time" },
  { icon: NotebookPen, title: "Auto Journal", text: "Every trade logged, nothing typed" },
] as const;

export function Hero() {
  return (
    <>
      {/* ================= BEAT 1: the first screen ================= */}
      {/* hero-timeline: exposes this section's scroll progress to the .scroll-* animations.
          Height: ~2/3 of the screen on phones (a full screen leaves big empty gaps
          around a short headline), the full screen from tablets up. */}
      <section className="hero-timeline theme-dark relative isolate flex min-h-[66svh] flex-col overflow-hidden md:min-h-svh">
        {/* Photo with cursor flashlight + parallax; zooms toward you as you scroll away.
            The wrapper's mask fades the photo out before the section's bottom edge,
            so the zoomed photo can never leave a visible seam there. */}
        <div className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_80%,transparent_100%)]">
          <HeroSpotlight className="scroll-zoom">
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
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          {/* Darkens the photo as you scroll away (see .scroll-darken) */}
          <div className="scroll-darken bg-background absolute inset-0 opacity-0" />
          {/* Fade into the page background at the bottom (also makes the headline readable) */}
          {/* `page`, not `background`: this section is a dark island, but it must fade into the
              real page colour (white in light mode) */}
          <div className="via-page/30 to-page absolute inset-0 bg-gradient-to-b from-transparent from-60% via-85% to-100%" />
          {/* Vignette: darkens the corners and edges */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(10_10_11/0.85)_100%)]" />
          {/* Darker top so the transparent navbar stays readable */}
          <div className="from-background/80 absolute inset-x-0 top-0 h-40 bg-gradient-to-b to-transparent" />
        </div>

        {/* The headline, centered on the screen (pt-16 offsets the 4rem navbar so it's
            centered in the VISIBLE area). Wrapper: recedes into the screen on scroll.
            Lines: slide up from behind a mask on load (overflow-hidden + animate-rise). */}
        <div className="scroll-recede mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center px-4 pt-20 pb-20 text-center md:px-6 md:pt-16 md:pb-16">
          <h1 className="font-display text-[clamp(3.25rem,15vw,10rem)] leading-[0.92] font-semibold tracking-[-0.045em] md:text-[clamp(3.25rem,10.5vw,10rem)]">
            <span className="block overflow-hidden pb-[0.06em]">
              <span className="animate-rise block">
                Wait like a jaguar
                {/* Red bearish candle as the full stop (the real "." stays for screen readers) */}
                <span className="sr-only">.</span>
                <HeadlineCandle trend="down" delay={700} />
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.06em]">
              <span className="animate-rise block [animation-delay:150ms]">
                {/* Amber text with a bright band of light sweeping across it */}
                <span className="animate-text-shine bg-[linear-gradient(110deg,var(--color-brand)_40%,#ffe2b3_50%,var(--color-brand)_60%)] [background-size:250%_100%] bg-clip-text text-transparent">
                  Trade like one
                </span>
                {/* Green bullish candle as the full stop */}
                <span className="sr-only">.</span>
                <HeadlineCandle trend="up" delay={1000} />
              </span>
            </span>
          </h1>
        </div>

        {/* Scroll cue */}
        <a
          href="#get-started"
          className="animate-fade-up text-muted hover:text-brand-ink absolute inset-x-0 bottom-6 mx-auto flex w-fit flex-col items-center gap-1 text-[11px] font-medium tracking-[0.2em] uppercase [animation-delay:900ms]"
        >
          Scroll
          <ChevronDown className="animate-nudge size-4" />
        </a>
      </section>

      {/* ================= BEAT 2: rises out of depth on scroll ================= */}
      <section
        id="get-started"
        className="mx-auto flex max-w-7xl scroll-mt-20 flex-col items-center px-4 pt-12 pb-32 text-center md:px-6 md:pt-16 md:pb-40"
      >
        <p className="reveal-3d text-foreground/60 max-w-3xl text-2xl leading-snug font-medium tracking-tight md:text-4xl">
          Practise on paper with real prices. Guardrails stop your worst habits.{" "}
          <span className="text-foreground">Go live only when you&apos;ve earned it.</span>
        </p>

        {/* Full-width stacked buttons on phones, side by side from sm up */}
        <div className="reveal-3d mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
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

        {/* Glass feature cards: 2 columns on phones, 4 on desktop.
            Each card's reveal range is shifted a little, so they rise one after another. */}
        <ul className="mt-16 grid w-full max-w-5xl grid-cols-2 gap-3 text-left md:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              className="glass reveal-3d relative overflow-hidden rounded-lg p-4"
              style={{ animationRange: `entry ${i * 10}% entry ${70 + i * 10}%` }}
            >
              {/* Light sweep that passes over each card, offset per card */}
              <span
                aria-hidden
                className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                style={{ animationDelay: `${i * 1.2}s` }}
              />
              <Icon className="text-brand-ink size-5" />
              <p className="mt-3 text-sm font-semibold">{title}</p>
              <p className="text-foreground/60 mt-1 text-xs leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
