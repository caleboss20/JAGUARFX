/**
 * The homepage's text-led sections, top to bottom after the tour:
 *   Steps -> Why Jaguar -> Ready-made plans -> Pricing -> FAQ -> Final call to action
 *
 * Server Components (no JavaScript): the FAQ uses <details>, which opens and
 * closes on its own. Every claim here is something the app does today;
 * what's still being built says "Coming soon".
 */
import {
  ArrowRight,
  Layers,
  LineChart,
  ShieldHalf,
  BadgeCheck,
  Check,
  Droplets,
  Plus,
  ShieldCheck,
  Sunrise,
  TrendingUp,
} from "lucide-react";
import Image from "next/image";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { Card, Rise, SectionHeading, Screenshot } from "./parts";

// ---------------------------------------------------------------------------
// 0. Who Jaguar is for: hope for the three kinds of traders who practise
// ---------------------------------------------------------------------------

const FOR_WHO = [
  {
    art: "forSprout",
    title: "You're just starting out",
    text: "Learn on live prices without paying for every lesson with real money. Make your mistakes here, where they cost nothing.",
  },
  {
    art: "forComeback",
    title: "You blew an account",
    text: "It happens to most traders. Rebuild your discipline with guardrails that stop revenge trades and a journal that shows you why.",
  },
  {
    art: "forTrophy",
    title: "You're aiming for a funded account",
    text: "Practise Equity Edge and FTMO challenges with their exact rules, free and as often as you need, before you buy the real one from the firm.",
  },
  {
    art: "target",
    title: "You've traded for years and only want to analyse",
    text: "Switch to Analysis mode: no balance or order panel, just the chart. Up to 8 charts at once, 105 indicators and the full set of drawing tools.",
  },
] as const;

export function ForWho() {
  return (
    <section id="for-you" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Every good trader was once where you are now. The difference is practice, done right.">
          Wherever you are, <span className="dim">you can get better.</span>
        </SectionHeading>
        <div className="mx-auto mt-10 grid max-w-6xl gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
          {FOR_WHO.map((w) => (
            <Rise
              key={w.title}
              art={w.art}
              artClass="left-8 right-auto h-[140px] md:h-[150px]"
              cardClass="h-auto min-h-[300px] flex-1 justify-start pt-28"
            >
              <h3 className="text-[22px] leading-tight font-semibold tracking-tight">{w.title}</h3>
              <p className="text-muted mt-3 text-[15px] leading-relaxed">{w.text}</p>
            </Rise>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 1. Three steps
// ---------------------------------------------------------------------------

const STEPS = [
  {
    n: "01",
    art: "paper",
    title: "Practise on paper",
    text: "Pick the balance you'd really put in, from $10, and trade it like it's your own money. Live crypto and forex prices, no card, no deposit.",
  },
  {
    n: "02",
    art: "plan",
    title: "Follow your plan",
    text: "Set your guardrails and your plan's checklist. Jaguar holds you to them on every trade.",
  },
  {
    n: "03",
    art: "license",
    title: "Earn your Trading License",
    text: "Prove 30 days of discipline, then take it to a real broker with your guardrails still on.",
    soon: true,
  },
] as const;

export function Steps() {
  return (
    <section id="how" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading>
          Your path to real trading, <span className="dim">in 3 steps</span>
        </SectionHeading>
        <div className="mx-auto mt-10 grid max-w-6xl gap-x-4 gap-y-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <Rise
              key={s.n}
              art={s.art}
              artClass="left-8 right-auto"
              cardClass="h-auto min-h-[300px] flex-1 justify-start pt-32 md:min-h-[330px]"
            >
              <span className="text-brand text-sm font-semibold tracking-wider">{s.n}</span>
              <h3 className="mt-3 text-[26px] leading-tight font-semibold tracking-tight">
                {s.title}
              </h3>
              <p className="text-muted mt-3 text-[15px] leading-relaxed">{s.text}</p>
              {"soon" in s && (
                <span className="text-muted border-foreground/[0.08] mt-auto w-fit rounded-full border px-3 py-1 text-xs">
                  Coming soon
                </span>
              )}
            </Rise>
          ))}
        </div>
        <div className="mt-12 flex justify-center">
          <ButtonLink href="/trade" className="h-13 rounded-xl px-7 text-base font-semibold">
            Start step one, free
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. Ready-made plans (the plan templates on the Strategy page)
// ---------------------------------------------------------------------------

const PLANS = [
  {
    icon: ShieldCheck,
    title: "Safe start",
    level: "Beginner",
    text: "The rules every new trader should follow first.",
  },
  {
    icon: TrendingUp,
    title: "Trend pullback",
    level: "Beginner",
    text: "Join a strong trend after a small pause.",
  },
  {
    icon: Droplets,
    title: "Liquidity sweep",
    level: "Intermediate",
    text: "Trade the reversal after stops get taken.",
  },
  {
    icon: Sunrise,
    title: "Session breakout",
    level: "Intermediate",
    text: "Trade the London breakout of the Asia range.",
  },
] as const;

export function ReadyPlans() {
  return (
    <section id="plans" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div>
            <SectionHeading
              align="left"
              intro="Not sure how to trade yet? Pick a plan that works for many traders: the steps to find a trade, the boxes to tick before you enter, and the limits that keep you safe. Then change anything you like."
            >
              Start with a plan. <span className="dim">Make it yours.</span>
            </SectionHeading>
            <ul className="mt-10 grid gap-x-6 gap-y-6 sm:grid-cols-2">
              {PLANS.map((r) => (
                <li key={r.title} className="flex gap-3.5">
                  <r.icon className="text-brand mt-0.5 size-5 shrink-0" aria-hidden />
                  <div>
                    <p className="font-semibold">
                      {r.title} <span className="text-muted text-xs font-normal">{r.level}</span>
                    </p>
                    <p className="text-muted mt-1 text-sm leading-relaxed">{r.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="rise-in">
            <Screenshot
              src="/home/app/rules.webp"
              alt="The Strategy page: a plan's steps and checklist, with its guardrails (risk per trade, trades a day, daily loss limit)"
            />
            <p className="text-muted mt-4 text-center text-xs">
              A plan open on the Strategy page: its steps, checklist and guardrails.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Take profit in parts: one trade, closed in pieces, drawn before you click
// ---------------------------------------------------------------------------

const PART_POINTS = [
  {
    icon: Layers,
    title: "Half at 1R, or thirds at 1R and 2R",
    text: "One tap splits your target. Each part closes on its own; it stays one trade in your journal.",
  },
  {
    icon: ShieldHalf,
    title: "The rest can't lose",
    text: "Tick one box and your stop moves to your entry after the first part closes.",
  },
  {
    icon: LineChart,
    title: "See it before you click",
    text: "A small picture of your own order shows where each part closes, what it banks, and what happens if price turns.",
  },
] as const;

export function TakeProfitParts() {
  return (
    <section id="parts" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <div className="rise-in order-2 lg:order-1">
            <Screenshot
              src="/home/app/take-profit-parts.webp"
              width={1440}
              height={1230}
              alt="The Trade screen with Take profit in parts set to thirds: a picture of the order shows part 1 closing at 1R, part 2 at 2R and the rest at the target, with the stop moving to entry"
            />
            <p className="text-muted mt-4 text-center text-xs">
              The real order ticket: thirds at 1R and 2R, with the stop moving up after part 1.
            </p>
          </div>
          <div className="order-1 lg:order-2">
            <SectionHeading
              align="left"
              intro="Pros rarely close a winner all at once. Jaguar lets you bank part of it early, protect the rest, and shows you exactly how it will play out before you place the order."
            >
              Take profit in parts. <span className="dim">Like the pros.</span>
            </SectionHeading>
            <ul className="mt-10 space-y-6">
              {PART_POINTS.map((r) => (
                <li key={r.title} className="flex gap-3.5">
                  <r.icon className="text-brand mt-0.5 size-5 shrink-0" aria-hidden />
                  <div>
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-muted mt-1 text-sm leading-relaxed">{r.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. Pricing
// ---------------------------------------------------------------------------

const PAPER = [
  "Start with the balance you'd really trade, from $10",
  "Live crypto and forex prices",
  "Guardrails, plans and checklists",
  "Automatic journal with trade replay, and full reports",
  "Manual and automatic backtesting",
  "Broker journal: import your MetaTrader history",
  "News, economic calendar and alerts",
];
const LIVE = [
  "Everything in Paper",
  "Trade your own broker account",
  "Your guardrails stay on when it's real",
];

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Pay only when you've proven you're ready to trade for real.">
          Practising is <span className="dim">free</span>
        </SectionHeading>
        <div className="mx-auto mt-14 grid max-w-4xl gap-4 md:grid-cols-2">
          <Card className="border-brand/30 flex flex-col p-8 md:p-10">
            <p className="text-lg font-semibold">Paper</p>
            <p className="mt-4 text-5xl font-semibold tracking-tight">Free</p>
            <p className="text-muted mt-2 text-sm">No card. No deposit. No time limit.</p>
            <ul className="mt-8 space-y-3.5">
              {PAPER.map((f) => (
                <li key={f} className="flex gap-3 text-[15px]">
                  <Check className="text-brand mt-0.5 size-4 shrink-0" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            {/* mt-auto + pt-10: always a clear gap above the button, and both
                cards' buttons line up at the bottom */}
            <div className="mt-auto pt-10">
              <ButtonLink href="/trade" className="h-12 w-full rounded-xl text-base font-semibold">
                Start paper trading
              </ButtonLink>
            </div>
          </Card>
          <Card glow={false} className="flex flex-col p-8 md:p-10">
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold">Live</p>
              <span className="text-muted border-foreground/[0.08] flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs">
                <BadgeCheck className="size-3.5" aria-hidden />
                Licensed traders
              </span>
            </div>
            <p className="mt-4 text-5xl font-semibold tracking-tight">Coming soon</p>
            <p className="text-muted mt-2 text-sm">Unlocks with your Trading License.</p>
            <ul className="mt-8 space-y-3.5">
              {LIVE.map((f) => (
                <li key={f} className="text-muted flex gap-3 text-[15px]">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-10">
              <a
                href="#how"
                className="bg-foreground/[0.06] hover:bg-foreground/[0.1] flex h-12 w-full items-center justify-center rounded-xl text-base font-semibold transition-colors"
              >
                How to earn your License
              </a>
            </div>
          </Card>
        </div>
        <p className="text-muted mt-8 text-center text-xs">
          Jaguar is software, not a broker. Your money always stays with your licensed broker.
        </p>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 5. FAQ
// ---------------------------------------------------------------------------

const FAQ = [
  {
    q: "Is Jaguar really free?",
    a: "Yes. Paper trading, the journal, plans, news and alerts are free, with no card and no time limit. Live trading will be a paid plan, once you've earned your Trading License.",
  },
  {
    q: "Can I lose real money?",
    a: "No. Everything on Jaguar is paper trading with virtual money. The prices are real; the money isn't. That's the point: make your mistakes here, where they cost nothing.",
  },
  {
    q: "Where do the prices come from?",
    a: "Live market data: crypto from Binance, the main forex pairs (EUR/USD, GBP/USD, AUD/USD, USD/CAD) from Kraken, and the other forex pairs from Yahoo Finance, which updates less often. Crypto and the Kraken pairs update many times a second while the market is open. Gold comes back once Jaguar has a price feed close enough to real gold.",
  },
  {
    q: "Is Jaguar a broker?",
    a: "No. Jaguar is a practice and analysis tool. We never hold your money, and nothing here is financial advice. When live trading arrives, your money stays with your own licensed broker.",
  },
  {
    q: "How do I know when I'm ready for real money?",
    a: "Your Dashboard has an honest check: enough practice, money that felt real (graduating from Wild to Apex), your rules kept, results over 50 trades, small losses, and no single lucky trade. Even when you pass, it says start small.",
  },
  {
    q: "I'm a complete beginner. Is it for me?",
    a: "It was built for you. Every number has a plain-English explanation, ready-made plans show you what to look for, and guardrails stop the classic beginner mistakes before they happen.",
  },
  {
    q: "Can I learn with my own mentor here?",
    a: "Yes, if your mentor has a class on Jaguar. They send you a link and a code. You practise on live prices with paper money, by their rules, and they see the trades you make for the class. Your own practice stays private. Never send a mentor money or a password through Jaguar.",
  },
  {
    q: "Do I need to create an account?",
    a: "Yes, and it's free: a name, an email and a password, no card. Your accounts, journal and plans are saved to it, so they're there on any device you log in on.",
  },
] as const;

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading>
          Questions, <span className="dim">answered</span>
        </SectionHeading>
        <div className="mx-auto mt-14 max-w-3xl space-y-3">
          {FAQ.map((f) => (
            <details
              key={f.q}
              className="group border-foreground/[0.06] bg-surface open:bg-surface-raised rounded-2xl border"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <Plus
                  className="text-muted size-5 shrink-0 transition-transform group-open:rotate-45"
                  aria-hidden
                />
              </summary>
              <p className="text-muted px-6 pb-6 text-[15px] leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 6. Final call to action
// ---------------------------------------------------------------------------

export function FinalCta() {
  return (
    <section className="pt-12 pb-28 md:pb-36">
      {/*
        No background of its own: the words and the emblem sit straight on
        the page. Colours for each theme: .cta-banner in globals.css.
      */}
      <Container>
        <div className="cta-banner">
          <div className="grid items-center gap-6 px-6 py-14 md:px-12 md:py-20 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h2 className="cta-banner-title text-[clamp(2.1rem,4.6vw,3.6rem)] leading-[1.05] font-semibold tracking-[-0.025em]">
                Wait like a jaguar.
                <br />
                Trade like one.
              </h2>
              <p className="cta-banner-text mt-5 max-w-md text-[17px] leading-relaxed md:text-lg">
                Open a free paper account in seconds. Real prices, real rules, zero risk.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <ButtonLink href="/trade" className="h-13 rounded-xl px-7 text-base font-semibold">
                  Start paper trading
                  <ArrowRight className="size-4" />
                </ButtonLink>
                <a
                  href="#platform"
                  className="cta-banner-button inline-flex h-13 items-center rounded-xl px-7 text-base font-semibold transition-colors"
                >
                  See the platform
                </a>
              </div>
            </div>
            <Image
              src="/home/3d/emblem.webp"
              alt=""
              width={718}
              height={416}
              sizes="(min-width: 1024px) 520px, 90vw"
              className="emblem-spin mx-auto w-full max-w-[520px]"
            />
          </div>
        </div>
      </Container>
    </section>
  );
}
