/**
 * Homepage: Hunt. The heading and three short steps on one side, real
 * screens of the app on the other (HuntGallery): remembering a setup, the
 * alarm, then and now, and your setups.
 *
 * Server Component, no JavaScript.
 */
import { Container } from "@/components/layout/container";
import { HuntGallery } from "./hunt-gallery";
import { SectionHeading } from "./parts";

const STEPS = [
  {
    title: "Right-click the candle",
    text: "Where your setup happened: Remember this setup. Missed one? Say if it was a long or a short. No screenshots, no forms.",
  },
  {
    title: "The jaguar watches",
    text: "Hunt checks every new candle for the same story playing out again, and with phone alerts on it keeps watching after you close Jaguar. It follows each one to its target or stop, and learns from your answers, so it gets sharper the more it sees.",
  },
  {
    title: "There's prey out there",
    text: "An alarm and your moment next to the chart right now. One click fills the order, another saves it to your strategy. And if a setup you lost on comes back, Jaguar shows you both charts before you press Place.",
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
          <HuntGallery />
        </div>
      </Container>
    </section>
  );
}
