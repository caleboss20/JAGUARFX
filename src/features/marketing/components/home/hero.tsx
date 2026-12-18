/**
 * Homepage hero: one big centered headline over a slow jaguar clip
 * (hero-video.tsx), the pitch,
 * two buttons, then a REAL screenshot of the Trade screen and a strip of plain
 * facts.
 *
 * Server Component; the scroll tilt of the screenshot and the counting numbers
 * are the only parts that ship JavaScript.
 */
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { CountUp } from "./count-up";
import { HeroTitle } from "./hero-title";
import { HeroVideo } from "./hero-video";
import { Screenshot } from "./parts";
import { ScrollTilt } from "./scroll-tilt";
import { MARKETS } from "@/features/market/symbols";

// Each number counts to its value as the strip scrolls into view.
// "$0" counts DOWN from $10,000: the real money you are not risking.
// The market count is read from the list the app offers, so it can't drift
// from the truth (it once said 15, and gold, after gold was switched off).
const FACTS = [
  { from: 10000, to: 0, prefix: "$", text: "Of your real money at risk while you practise" },
  { to: MARKETS.length, text: "Markets with live prices: crypto and forex" },
  { to: 8, text: "Live charts on one screen, free" },
  { to: 100, suffix: "%", text: "Of your orders sized from the risk you set" },
] as const;

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pt-28 md:pt-36">
      <HeroVideo />
      <Container className="text-center">
        <HeroTitle />
        <p className="text-muted mx-auto mt-7 max-w-2xl text-[17px] leading-relaxed text-pretty md:text-xl">
          Jaguar is a charting, analytics and paper-trading platform with risk management built in.
          Read the market on pro charts, see what works in your own numbers, and trade live prices
          with virtual money, every order sized from what you&apos;re willing to lose.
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
              src="/home/app/trade.webp"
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
