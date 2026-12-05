/**
 * Homepage hero: one big centered headline over a slowly turning golden diamond
 * (<HeroGem />, drawn live on a canvas), the pitch, two buttons, then a REAL
 * screenshot of the Trade screen and a strip of plain facts.
 *
 * Server Component; the diamond, the scroll tilt of the screenshot and the
 * counting numbers are the only parts that ship JavaScript.
 */
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { CountUp } from "./count-up";
import { HeroGem } from "./hero-gem";
import { Screenshot } from "./parts";
import { ScrollTilt } from "./scroll-tilt";

// Each number counts to its value as the strip scrolls into view.
// "$0" counts DOWN from $10,000: the real money you are not risking.
const FACTS = [
  { from: 10000, to: 0, prefix: "$", text: "Of your real money at risk while you practise" },
  { to: 15, text: "Markets with live prices: crypto, forex and gold" },
  { to: 24, suffix: "/7", text: "Crypto prices that never stop, like the real market" },
  { to: 100, suffix: "%", text: "Of your trades journaled for you, charts included" },
] as const;

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pt-28 md:pt-36">
      {/* The diamond sits behind the headline, fading out at its edges */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 flex h-[760px] justify-center [mask-image:radial-gradient(ellipse_60%_60%_at_50%_45%,black_40%,transparent_100%)] md:h-[900px]"
      >
        <HeroGem className="h-full w-full max-w-[1100px]" />
      </div>

      <Container className="text-center">
        <h1 className="mx-auto mt-10 max-w-5xl text-[clamp(2.9rem,8.4vw,6.6rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance md:mt-16">
          <span className="raised">Become the trader</span>
          <br />
          <span className="dim">you know you can be.</span>
        </h1>
        <p className="text-muted mx-auto mt-7 max-w-2xl text-[17px] leading-relaxed text-pretty md:text-xl">
          Jaguar is where you get better at trading. Practise on live prices with virtual money,
          learn from every trade, and build the discipline real money demands.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="/trade" className="h-13 rounded-xl px-7 text-base font-semibold">
            Start paper trading
            <ArrowRight className="size-4" />
          </ButtonLink>
          <a
            href="#platform"
            className="text-foreground border-foreground/[0.08] bg-foreground/[0.05] hover:bg-foreground/[0.1] inline-flex h-13 items-center rounded-xl border px-7 text-base font-semibold backdrop-blur transition-colors"
          >
            Take the tour
          </a>
        </div>
      </Container>

      <Container className="mt-24 md:mt-36">
        <div className="relative mx-auto max-w-6xl">
          <ScrollTilt>
            <Screenshot
              src="/home/trade.webp"
              alt="The Jaguar Trade screen: a live BTC/USD chart with EMA and RSI, the plan checklist and the order ticket"
              priority
            />
          </ScrollTilt>
          <p className="text-muted mt-4 text-center text-xs">
            The real Trade screen. Sample paper account, real BTC prices.
          </p>
        </div>
      </Container>

      <Container className="mt-16 md:mt-24">
        <dl className="border-foreground/[0.06] bg-foreground/[0.06] mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden rounded-3xl border lg:grid-cols-4">
          {FACTS.map((f) => (
            <div key={f.text} className="bg-surface px-6 py-7 md:px-8 md:py-9">
              <dt className="text-4xl font-semibold tracking-tight md:text-5xl">
                <CountUp
                  from={"from" in f ? f.from : 0}
                  to={f.to}
                  prefix={"prefix" in f ? f.prefix : ""}
                  suffix={"suffix" in f ? f.suffix : ""}
                />
              </dt>
              <dd className="text-muted mt-3 text-sm leading-relaxed md:text-[15px]">{f.text}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
