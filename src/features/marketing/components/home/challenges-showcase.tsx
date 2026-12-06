/**
 * Homepage: prop-firm challenges. Two plain firm cards (no colours, no icons:
 * the founder's taste) listing every challenge with its real numbers, straight from the
 * presets in features/challenge/rules.ts, so the homepage never disagrees
 * with the app. Then four plain promises: exact rules, fees counted,
 * readiness, rewards and a certificate.
 *
 * Server Component. Firms named in plain text, no logos; "not affiliated".
 */
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { PRESETS, type ChallengePreset, type FirmId } from "@/features/challenge/rules";
import { FirmCards } from "@/features/challenge/components/firm-cards";
import { SectionHeading } from "./parts";

const PROMISES = [
  {
    title: "The firm's exact rules",
    text: "Targets, daily and max loss, minimum days, leverage, news rules, even when the firm's day starts. Dated, from each firm's own pages.",
  },
  {
    title: "Fees counted, never charged",
    text: "Each try shows the fee you'd have paid, so you see what failing really costs. Here it costs nothing.",
  },
  {
    title: "Know when you're ready",
    text: "Pass 3 times in a row and you're ready. Fail, and Jaguar shows which rule ends your tries.",
  },
  {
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

        <div className="mx-auto mt-12 max-w-6xl">
          <FirmCards
            plain
            href="/challenges"
            below={{ "equity-edge": <RulesTable firm="equity-edge" />, ftmo: <RulesTable firm="ftmo" /> }}
          />
        </div>

        <div className="mx-auto mt-5 grid max-w-6xl gap-5 sm:grid-cols-2">
          {PROMISES.map((p) => (
            <div key={p.title} className="border-border bg-surface rounded-3xl border p-8">
              <h3 className="text-[24px] leading-tight font-bold tracking-tight">{p.title}</h3>
              <p className="text-muted mt-3 text-[17px] leading-relaxed">{p.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex justify-center">
          <ButtonLink href="/challenges" className="h-13 rounded-xl px-7 text-base font-semibold">
            Try a challenge free <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}

/** Every challenge of one firm with its real numbers (from the app's presets). */
function RulesTable({ firm }: { firm: FirmId }) {
  const presets = PRESETS.filter((p) => p.firm === firm);
  const name = presets[0]?.firmName ?? "";
  return (
    <>
      <table className="mt-4 w-full text-left text-[17px]">
        <thead>
          <tr className="text-muted text-[12.5px] tracking-wide uppercase">
            <th className="py-2 font-semibold">Challenge</th>
            <th className="py-2 font-semibold">Target</th>
            <th className="py-2 font-semibold">Daily loss</th>
            <th className="py-2 font-semibold">Max loss</th>
          </tr>
        </thead>
        <tbody className="divide-border divide-y">
          {presets.map((p) => (
            <tr key={p.id}>
              <td className="py-3 pr-3 font-semibold">{p.name}</td>
              <td className="py-3 pr-3 text-[19px] font-bold tabular-nums">{targets(p)}</td>
              <td className="py-3 pr-3 text-[19px] font-bold tabular-nums">{p.dailyLossPct}%</td>
              <td className="py-3 text-[19px] font-bold tabular-nums">
                {p.maxLossPct}%
                {p.maxLossType === "trailing" && (
                  <span className="text-muted block text-[12.5px] font-medium">trailing</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted mt-5 text-[14px]">
        Rules checked {presets[0]?.checked}. Not affiliated with {name}.
      </p>
    </>
  );
}
