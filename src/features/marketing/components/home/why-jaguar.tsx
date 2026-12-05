/**
 * "Why traders choose Jaguar": a bento of soft cards, laid out like
 * EquityEdge's "Why should you join" section:
 *
 *   [ real person + 3D tiles ] [ shield      ] [ journal book ]
 *   [ account cards ] [ plan on the chart: line, stop and target ]
 *   [ bell        ] [ candlesticks ] [ globe                    ]
 *
 * - The cards have no top edge: they start clear and fill in toward the
 *   bottom, so they melt into the page instead of sitting in boxes.
 * - Big gold 3D objects (public/home/3d, rendered for Jaguar in three.js)
 *   rise out of the top of each card, never cropped.
 * - Titles: first words white, the rest grey (EquityEdge style).
 *
 * Server Component, no JavaScript.
 */
import Image from "next/image";
import { Container } from "@/components/layout/container";
import { HoverArt, HoverCard, HoverLight } from "./hover-card";
import { Rise, SectionHeading, SoftCard } from "./parts";

export function WhyJaguar() {
  return (
    <section className="py-24 md:py-32">
      <Container>
        <SectionHeading intro="Most tools show you your mistakes after they cost you. Jaguar steps in before.">
          Why traders <span className="dim">choose</span> Jaguar
        </SectionHeading>

        <div className="mx-auto mt-10 grid max-w-6xl gap-x-4 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Row 1 */}
          <PersonCard />
          <Rise art="shield" artClass="rotate-3">
            <Title
              title="Guardrails"
              dim="that work"
              text="A daily loss limit, a cap on trades and on risk, even when you move a stop. Lock them, or just get warned."
            />
          </Rise>
          <Rise art="book" artClass="right-10 rotate-3">
            <Title
              title="A journal"
              dim="that fills itself"
              text="Charts, prices, timing and costs saved for every trade. You add how it felt."
            />
          </Rise>

          {/* Row 2 */}
          <Rise art="accounts" artClass="-rotate-3">
            <Title
              title="Several"
              dim="paper accounts"
              text="One per strategy, or a fresh one for each challenge. Switch in one click."
            />
          </Rise>
          <PlanCard />

          {/* Row 3 */}
          <Rise art="bell" artClass="-rotate-6">
            <Title
              title="Alerts"
              dim="that find you"
              text="Sounds and desktop notifications when an order fills or a stop or target is hit."
            />
          </Rise>
          <Rise art="candles">
            <Title
              title="Pro chart"
              dim="tools"
              text="Dozens of drawing tools, patterns, indicators and chart types."
            />
          </Rise>
          <Rise art="globe" className="md:col-span-2 lg:col-span-1">
            <Title
              title="News before"
              dim="it moves you"
              text="Live headlines and a calendar that warns you before a big report."
            />
          </Rise>
        </div>
      </Container>
    </section>
  );
}

function Title({ title, dim, text }: { title: string; dim: string; text: string }) {
  return (
    <>
      <h3 className="text-[26px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[28px]">
        {title}
        <br />
        <span className="dim">{dim}</span>
      </h3>
      <p className="text-muted mt-3 max-w-[280px] text-[15px] leading-relaxed">{text}</p>
    </>
  );
}

/**
 * A real person (cut out of the studio photo) standing up out of the card,
 * with two small 3D app tiles floating beside him.
 * Photo: Gustavo Rangel on Pexels (free licence; cropped, the phone's logo
 * covered, the studio background removed).
 */
function PersonCard() {
  return (
    <div className="rise-in relative">
      {/* Clipped at the bottom only: the photo ends at the card's bottom
          edge, his head rises above the card's top. */}
      <HoverCard className="relative isolate h-[400px] overflow-hidden rounded-b-3xl">
        <SoftCard className="absolute inset-x-0 top-20 bottom-0 -z-30">
          <HoverLight />
        </SoftCard>
        <HoverArt
          className="absolute inset-x-0 top-0 -z-20 flex h-[115%] justify-center"
          depth={6}
          grow={0.03}
          rise={4}
        >
          <Image
            src="/home/trader.webp"
            alt=""
            width={1000}
            height={1239}
            sizes="(min-width: 1024px) 380px, 90vw"
            className="h-full w-auto max-w-none"
          />
        </HoverArt>
        <span className="sr-only">A smiling young trader holding up his phone</span>
        <HoverArt
          className="absolute top-[26%] left-[6%] -z-10 w-[64px] md:w-[76px]"
          depth={22}
          grow={0.08}
          rise={8}
        >
          <div className="art-float">
            <Image
              src="/home/3d/tileChart.webp"
              alt=""
              width={387}
              height={400}
              sizes="90px"
              className="h-auto w-full"
            />
          </div>
        </HoverArt>
        <HoverArt
          className="absolute top-[12%] right-[6%] -z-10 w-[62px] md:w-[72px]"
          depth={26}
          grow={0.08}
          rise={10}
        >
          <div className="art-float" style={{ animationDelay: "-3s" }}>
            <Image
              src="/home/3d/tileClaw.webp"
              alt=""
              width={375}
              height={400}
              sizes="90px"
              className="h-auto w-full"
            />
          </div>
        </HoverArt>
        {/* fade the photo into the card so the title reads */}
        <div
          aria-hidden
          className="from-surface via-surface/85 absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-8 text-center">
          <h3 className="text-[26px] leading-[1.1] font-semibold tracking-[-0.02em] md:text-[28px]">
            Made for real people
          </h3>
          <p className="text-muted mt-2 text-[15px]">
            Plain English on every screen, built for people starting out.
          </p>
        </div>
      </HoverCard>
    </div>
  );
}

/**
 * Wide card: a price line with the trader's stop and target, like the trade
 * plan you set on the chart. The line climbs out of the top of the card.
 * Green and red here ARE profit and loss.
 */
function PlanCard() {
  // A made-up price path: dips toward the stop, then runs to the target.
  const path =
    "M0 150 L40 142 L70 156 L100 138 L130 150 L160 128 L185 140 L215 120 L240 132 L270 104 L300 112 L330 86 L355 96 L385 66 L410 74 L440 48 L470 56 L500 30";
  return (
    <div className="rise-in relative md:col-span-2 lg:col-span-2">
      <HoverCard className="relative isolate pt-20">
        <SoftCard className="flex h-[320px] flex-col justify-end p-8">
          <HoverLight />
          <Title
            title="Your plan,"
            dim="on the chart"
            text="Tick your entry checklist before you trade. Mid-trade, click it to see what you risked and planned to make. About to close a winner early? Jaguar shows how your last early closes ended."
          />
        </SoftCard>
        <HoverArt
          className="pointer-events-none absolute top-4 right-0 h-[60%] w-[62%]"
          depth={10}
          grow={0.02}
          rise={6}
        >
          <svg
            viewBox="0 0 500 180"
            preserveAspectRatio="none"
            aria-hidden
            className="h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id="plan-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--color-brand)" stopOpacity="0.2" />
                <stop offset="1" stopColor="var(--color-brand)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${path} L500 180 L0 180 Z`} fill="url(#plan-fill)" />
            <path
              d={path}
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1="0"
              x2="500"
              y1="166"
              y2="166"
              stroke="var(--color-loss)"
              strokeDasharray="5 5"
              strokeOpacity="0.7"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1="0"
              x2="500"
              y1="30"
              y2="30"
              stroke="var(--color-profit)"
              strokeDasharray="5 5"
              strokeOpacity="0.7"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </HoverArt>
        <HoverArt className="absolute top-[2%] right-6" depth={20} grow={0.06} rise={8}>
          <span className="bg-profit block rounded-full px-3.5 py-1.5 text-sm font-semibold text-white">
            Target +2R
          </span>
        </HoverArt>
        <HoverArt className="absolute top-[56%] right-[30%]" depth={20} grow={0.06} rise={4}>
          <span className="bg-loss block rounded-full px-3.5 py-1.5 text-sm font-semibold text-white">
            Stop -1R
          </span>
        </HoverArt>
      </HoverCard>
    </div>
  );
}
