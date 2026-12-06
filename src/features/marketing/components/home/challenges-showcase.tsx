/**
 * Homepage: prop-firm challenges. Two firm cards (Equity Edge green, FTMO
 * blue) listing every challenge with its real numbers, straight from the
 * presets in features/challenge/rules.ts, so the homepage never disagrees
 * with the app. Then four plain promises: exact rules, fees counted,
 * readiness, rewards and a certificate.
 *
 * Server Component. Firms named in plain text, no logos; "not affiliated".
 */
import { ArrowRight, Award, Gauge, Receipt, ScrollText } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FIRM_BG } from "@/features/challenge/firm-style";
import { PRESETS, type ChallengePreset, type FirmId } from "@/features/challenge/rules";
import { SectionHeading } from "./parts";

const FIRMS: { id: FirmId; name: string; line: string }[] = [
  {
    id: "equity-edge",
    name: "Equity Edge",
    line: "1-Step and 2-Step, Legacy, Swift and Flagship.",
  },
  { id: "ftmo", name: "FTMO", line: "2-Step, 1-Step and the Instant account." },
];

const PROMISES = [
  {
    icon: ScrollText,
    title: "The firm's exact rules",
    text: "Targets, daily and max loss, minimum days, leverage, news rules, even when the firm's day starts. Dated, from each firm's own pages.",
  },
  {
    icon: Receipt,
    title: "Fees counted, never charged",
    text: "Each try shows the fee you'd have paid, so you see what failing really costs. Here it costs nothing.",
  },
  {
    icon: Gauge,
    title: "Know when you're ready",
    text: "Pass 3 times in a row and you're ready. Fail, and Jaguar shows which rule ends your tries.",
  },
  {
    icon: Award,
    title: "Rewards and a certificate",
    text: "Funded: take your share every 14 days, like the firm pays. Ready: a certificate to print.",
  },
] as const;

const targets = (p: ChallengePreset) =>
  p.steps === 0 ? "No target" : p.targets.map((t) => `${t}%`).join(" + ");

export function ChallengesShowcase() {
  return (
    <section id="challenges" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Most traders fail a prop-firm challenge on a rule they didn't fully understand, and pay again. Practise the real rules here first, as many times as you need.">
          Pass the challenge here. <span className="dim">Then pay for the real one.</span>
        </SectionHeading>

        <div className="mx-auto mt-12 grid max-w-6xl gap-5 lg:grid-cols-2">
          {FIRMS.map((f) => {
            const presets = PRESETS.filter((p) => p.firm === f.id);
            return (
              <article
                key={f.id}
                className={cn(
                  "relative isolate overflow-hidden rounded-2xl p-7 text-white shadow-lg sm:p-8",
                  FIRM_BG[f.id],
                )}
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1/2 bg-gradient-to-b from-white/10 to-transparent"
                />
                <p className="text-[12.5px] font-semibold tracking-[0.08em] text-white/85 uppercase">
                  {f.name}
                </p>
                <h3 className="mt-2 text-[26px] leading-tight font-bold tracking-tight">
                  {presets.length} challenges, rule for rule
                </h3>
                <p className="mt-1 text-[14.5px] text-white/80">{f.line}</p>

                <table className="mt-6 w-full text-left text-[13.5px]">
                  <thead>
                    <tr className="text-[11.5px] tracking-wide text-white/70 uppercase">
                      <th className="pb-2 font-semibold">Challenge</th>
                      <th className="pb-2 font-semibold">Target</th>
                      <th className="pb-2 font-semibold">Daily loss</th>
                      <th className="pb-2 font-semibold">Max loss</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/15">
                    {presets.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-2 font-semibold">{p.name}</td>
                        <td className="py-2 pr-2 tabular-nums">{targets(p)}</td>
                        <td className="py-2 pr-2 tabular-nums">{p.dailyLossPct}%</td>
                        <td className="py-2 tabular-nums">
                          {p.maxLossPct}%
                          {p.maxLossType === "trailing" && (
                            <span className="text-white/70"> trailing</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-4 text-[12px] text-white/65">
                  Rules checked {presets[0]?.checked}. Not affiliated with {f.name}.
                </p>
              </article>
            );
          })}
        </div>

        <div className="mx-auto mt-6 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROMISES.map((p) => (
            <div key={p.title} className="border-border bg-surface rounded-2xl border p-6">
              <span className="bg-brand/12 text-brand-ink grid size-10 place-items-center rounded-xl">
                <p.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-[17px] font-semibold tracking-tight">{p.title}</h3>
              <p className="text-muted mt-2 text-[14.5px] leading-relaxed">{p.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex justify-center">
          <ButtonLink href="/challenges" className="h-13 rounded-xl px-7 text-base font-semibold">
            Try a challenge free <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
