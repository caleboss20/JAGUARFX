/**
 * The homepage's text-led sections, top to bottom after the tour:
 *   Steps -> Why Jaguar -> Real broker rules -> Pricing -> FAQ -> Final call to action
 *
 * Server Components (no JavaScript): the FAQ uses <details>, which opens and
 * closes on its own. Every claim here is something the app does today;
 * what's still being built says "Coming soon".
 */
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleDollarSign,
  Clock4,
  Layers,
  Lock,
  Plus,
  Scale,
  Wallet,
} from "lucide-react";
import Image from "next/image";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Container } from "@/components/layout/container";
import { Card, SectionHeading, Screenshot } from "./parts";

// ---------------------------------------------------------------------------
// 1. Three steps
// ---------------------------------------------------------------------------

const STEPS = [
  {
    n: "01",
    title: "Practise on paper",
    text: "Pick the balance you'd really put in, $100 or $10,000, and trade it like it's your own money. Live crypto, forex and gold prices, no card, no deposit.",
  },
  {
    n: "02",
    title: "Follow your plan",
    text: "Set your guardrails and your plan's checklist. Jaguar holds you to them on every trade.",
  },
  {
    n: "03",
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
          Trade for real in <span className="dim">3 easy</span> steps
        </SectionHeading>
        <div className="mx-auto mt-14 grid max-w-6xl gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.n} className="flex min-h-[300px] flex-col p-7 md:min-h-[360px] md:p-8">
              <span className="text-brand text-sm font-semibold tracking-wider">{s.n}</span>
              <h3 className="mt-4 text-[26px] leading-tight font-semibold tracking-tight">
                {s.title}
              </h3>
              <p className="text-muted mt-3 text-[15px] leading-relaxed">{s.text}</p>
              {"soon" in s && (
                <span className="text-muted border-foreground/[0.08] mt-auto w-fit rounded-full border px-3 py-1 text-xs">
                  Coming soon
                </span>
              )}
            </Card>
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
// 2. Why Jaguar (bento grid)
// ---------------------------------------------------------------------------

const WHY = [
  {
    art: "shield",
    title: "Guardrails that work",
    text: "A daily loss limit, a maximum number of trades and a risk cap per trade. Lock them, or just get warned: your choice.",
    big: true,
  },
  {
    art: "target",
    title: "Your plan, on the chart",
    text: "Tick your entry checklist before you trade. Jaguar records how many boxes you ticked.",
  },
  {
    art: "book",
    title: "A journal that fills itself",
    text: "Charts, prices, timing and costs are saved for every trade. You only add how it felt.",
  },
  {
    art: "candles",
    title: "Pro chart tools",
    text: "Dozens of drawing tools, patterns, Gann, indicators and chart types, in a chart you already know how to use.",
  },
  {
    art: "globe",
    title: "News before it moves you",
    text: "An economic calendar and live headlines, with a heads-up on the ticket before a big report.",
  },
  {
    art: "stack",
    title: "Several paper accounts",
    text: "Keep one account per strategy, or a fresh one for each challenge, and switch in one click.",
  },
  {
    art: "bell",
    title: "Alerts that find you",
    text: "Sounds and desktop notifications when an order fills or a stop or target is hit.",
    big: true,
  },
] as const;

/**
 * A gold 3D object rendered for Jaguar (public/home/3d, made in three.js:
 * see public/home/3d/README.md). Decorative: the card's title says it all.
 */
function Art({ name, className }: { name: string; className?: string }) {
  return (
    <Image
      src={`/home/3d/${name}.webp`}
      alt=""
      width={640}
      height={640}
      sizes="200px"
      className={cn("object-contain drop-shadow-[0_18px_30px_rgb(0_0_0/0.35)]", className)}
    />
  );
}

export function WhyJaguar() {
  return (
    <section className="py-24 md:py-32">
      <Container>
        <SectionHeading intro="Most tools show you your mistakes after they cost you. Jaguar steps in before.">
          Why traders <span className="dim">choose</span> Jaguar
        </SectionHeading>
        <div className="mx-auto mt-14 grid max-w-6xl gap-4 md:grid-cols-3">
          {WHY.map((w) =>
            "big" in w ? (
              <Card key={w.title} className="p-8 md:col-span-2 md:p-10">
                <div className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
                  <div className="sm:order-first">
                    <h3 className="text-2xl font-semibold tracking-tight md:text-[28px]">
                      {w.title}
                    </h3>
                    <p className="text-muted mt-3 max-w-md text-[15px] leading-relaxed md:text-base">
                      {w.text}
                    </p>
                  </div>
                  <Art name={w.art} className="order-first size-36 sm:order-none md:size-48" />
                </div>
              </Card>
            ) : (
              <Card key={w.title} glow={false} className="p-8">
                <Art name={w.art} className="size-28" />
                <h3 className="mt-6 text-xl font-semibold tracking-tight md:text-[22px]">
                  {w.title}
                </h3>
                <p className="text-muted mt-2.5 max-w-md text-[15px] leading-relaxed">{w.text}</p>
              </Card>
            ),
          )}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. Real broker rules
// ---------------------------------------------------------------------------

const RULES = [
  { icon: Scale, title: "Bid and ask spread", text: "Buy at the ask, close at the bid." },
  {
    icon: Clock4,
    title: "Swap at 5pm New York",
    text: "Triple on Wednesday for forex and gold.",
  },
  { icon: Layers, title: "Lots in 0.01 steps", text: "1,000 units of a pair, 1 ounce of gold." },
  {
    icon: Wallet,
    title: "Leverage and margin",
    text: "Up to 100:1 on forex, 20:1 on crypto.",
  },
  { icon: Lock, title: "Stop out at 50%", text: "Like regulated brokers, before you go negative." },
  {
    icon: CircleDollarSign,
    title: "Real market hours",
    text: "Forex opens Sunday 5pm, closes Friday 5pm New York.",
  },
] as const;

export function RealRules() {
  return (
    <section id="rules" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <div>
            <SectionHeading
              align="left"
              intro="Paper trading only teaches you something if it costs what real trading costs. Jaguar uses the same rules as real brokers, so going live holds no surprises."
            >
              Real broker rules. <span className="dim">No surprises later.</span>
            </SectionHeading>
            <ul className="mt-10 grid gap-x-6 gap-y-6 sm:grid-cols-2">
              {RULES.map((r) => (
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
          <div className="rise-in">
            <Screenshot
              src="/home/review.webp"
              alt="A trade review: the result in dollars and in R, entry and exit, costs and swap"
            />
            <p className="text-muted mt-4 text-center text-xs">
              Every trade shows its real costs: spread, swap and the result in R.
            </p>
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
  "Start with the balance you'd really trade, from $10 to $1M",
  "Live crypto, forex and gold prices",
  "Guardrails, plans and checklists",
  "Automatic journal with trade replay",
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
            <ButtonLink
              href="/trade"
              className="mt-10 h-12 rounded-xl text-base font-semibold md:mt-auto"
            >
              Start paper trading
            </ButtonLink>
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
    a: "Live market data: crypto from Binance, forex pairs from Kraken, and gold from the PAXG gold token. Prices update many times a second while the market is open.",
  },
  {
    q: "Is Jaguar a broker?",
    a: "No. Jaguar is a practice and analysis tool. We never hold your money, and nothing here is financial advice. When live trading arrives, your money stays with your own licensed broker.",
  },
  {
    q: "I'm a complete beginner. Is it for me?",
    a: "It was built for you. Every number has a plain-English explanation, ready-made plans show you what to look for, and guardrails stop the classic beginner mistakes before they happen.",
  },
  {
    q: "Do I need to create an account?",
    a: "Not yet. Open the Trade screen and start: your paper account, journal and plans are saved in your browser. Accounts that sync across devices are coming.",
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
      <Container>
        {/* Glowing amber frame, like the big prop-firm sites' closing banner */}
        <div className="from-brand/70 via-brand/15 to-brand/60 mx-auto max-w-6xl rounded-[2rem] bg-gradient-to-r p-[2px] shadow-[0_0_80px_-20px_rgb(255_163_26/0.45)]">
          <div className="bg-background relative isolate grid items-center gap-6 overflow-hidden rounded-[calc(2rem-2px)] px-7 py-12 md:px-14 md:py-16 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h2 className="text-brand-ink text-[clamp(2.1rem,4.6vw,3.6rem)] leading-[1.05] font-semibold tracking-[-0.025em]">
                Wait like a jaguar.
                <br />
                Trade like one.
              </h2>
              <p className="text-muted mt-5 max-w-md text-[17px] leading-relaxed md:text-lg">
                Open a free paper account in seconds. Real prices, real rules, zero risk.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <ButtonLink href="/trade" className="h-13 rounded-xl px-7 text-base font-semibold">
                  Start paper trading
                  <ArrowRight className="size-4" />
                </ButtonLink>
                <a
                  href="#platform"
                  className="text-foreground border-foreground/[0.08] bg-foreground/[0.05] hover:bg-foreground/[0.1] inline-flex h-13 items-center rounded-xl border px-7 text-base font-semibold transition-colors"
                >
                  See the platform
                </a>
              </div>
            </div>
            <div className="relative -my-6 lg:-my-16">
              <div
                aria-hidden
                className="absolute inset-0 -z-10 bg-[radial-gradient(closest-side,rgb(255_163_26/0.38),transparent)] blur-2xl"
              />
              <Image
                src="/home/3d/emblem.webp"
                alt=""
                width={730}
                height={417}
                sizes="(min-width: 1024px) 520px, 90vw"
                className="mx-auto w-full max-w-[520px]"
              />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
