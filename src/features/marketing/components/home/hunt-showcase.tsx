/**
 * Homepage: Hunt. The heading and three short steps on one side, a real
 * screenshot of the app on the other: the chart's right-click menu with
 * "Remember this setup", and the jaguar eye ("Watching 3") on the chart.
 *
 * Server Component, no JavaScript.
 */
import { Container } from "@/components/layout/container";
import { SectionHeading, Screenshot } from "./parts";

const STEPS = [
  {
    title: "Right-click the candle",
    text: "Where your setup happened, or the trade you missed. Pick Remember this setup. No screenshots, no forms.",
  },
  {
    title: "The jaguar watches",
    text: "While Jaguar is open, Hunt checks every new candle for the same story playing out again.",
  },
  {
    title: "There's prey out there",
    text: "An alarm and your moment next to the chart right now. One click fills the order. You still press Place.",
  },
] as const;

export function HuntShowcase() {
  return (
    <section id="hunt" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)] lg:gap-14">
          <div>
            <SectionHeading
              align="left"
              intro="Every trader has watched their own setup play out without them. Jaguar remembers your setups and tells you when the chart repeats one."
            >
              Never miss <span className="dim">your setup twice.</span>
            </SectionHeading>
            <ol className="border-foreground/[0.08] mt-10 space-y-6 border-l pl-6">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <p className="text-brand text-xs font-semibold tracking-wider">0{i + 1}</p>
                  <h3 className="mt-1 text-[19px] leading-tight font-semibold tracking-tight">
                    {s.title}
                  </h3>
                  <p className="text-muted mt-1.5 text-[15px] leading-relaxed">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <Screenshot
            src="/home/hunt-menu.webp"
            alt="The Trade chart with its right-click menu open on a candle, showing Remember this setup and I missed this trade, and the jaguar eye on the chart watching 3 setups"
            className="rise-in"
            width={1300}
            height={812}
            sizes="(min-width: 1024px) 60vw, 92vw"
          />
        </div>
      </Container>
    </section>
  );
}
