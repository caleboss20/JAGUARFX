/**
 * Homepage: prop-firm challenges. Two plain firm cards (no colours, no icons:
 * the founder's taste) listing every challenge with its real numbers, straight from the
 * presets in features/challenge/rules.ts, so the homepage never disagrees
 * with the app. Then four promises, each drawn as a small piece of the real
 * screen (no icons), and a sample certificate.
 *
 * Server Component. Firms named in plain text, no logos; "not affiliated".
 */
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { PRESETS, type ChallengePreset, type FirmId } from "@/features/challenge/rules";
import { FirmCards } from "@/features/challenge/components/firm-cards";
import { CertificateArt } from "@/features/challenge/components/certificate";
import { SectionHeading } from "./parts";

const PROMISES = [
  {
    title: "The firm's exact rules",
    text: "Targets, daily and max loss, minimum days, leverage, news rules, even when the firm's day starts. Dated, from each firm's own pages.",
    art: <RulesArt />,
  },
  {
    title: "Fees counted, never charged",
    text: "Each try shows the fee you'd have paid, so you see what failing really costs. Here it costs nothing.",
    art: <FeesArt />,
  },
  {
    title: "Know when you're ready",
    text: "Pass 3 times in a row and you're ready. Fail, and Jaguar shows which rule ends your tries.",
    art: <ReadyArt />,
  },
  {
    title: "Rewards every 14 days",
    text: "Once funded, take your share every 14 days, like the firm pays. The balance goes back to the start, like at the firm.",
    art: <RewardArt />,
  },
];

const targets = (p: ChallengePreset) =>
  p.steps === 0 ? "No target" : p.targets.map((t) => `${t}%`).join(" + ");

export function ChallengesShowcase() {
  return (
    <section id="challenges" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Most traders fail a prop-firm challenge on a rule they didn't fully understand, and pay again. Practise the real rules here first, as many times as you need.">
          Pass the challenge here. <span className="dim">Then pay for the real one.</span>
        </SectionHeading>

        <div className="mx-auto mt-12 max-w-5xl">
          <FirmCards
            plain
            href="/challenges"
            below={{
              "equity-edge": <RulesTable firm="equity-edge" />,
              ftmo: <RulesTable firm="ftmo" />,
            }}
          />
        </div>

        <div className="mx-auto mt-5 grid max-w-5xl gap-5 sm:grid-cols-2">
          {PROMISES.map((p) => (
            <div key={p.title} className="border-border bg-surface rounded-3xl border p-8">
              <div className="bg-background/60 border-border mb-6 rounded-2xl border p-5">
                {p.art}
              </div>
              <h3 className="text-[24px] leading-tight font-bold tracking-tight">{p.title}</h3>
              <p className="text-muted mt-3 text-[17px] leading-relaxed">{p.text}</p>
            </div>
          ))}
        </div>

        {/* The certificate, as you'd get it */}
        <div className="border-border bg-surface mx-auto mt-5 grid max-w-5xl items-center gap-8 rounded-3xl border p-8 sm:p-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-brand text-[14px] font-semibold tracking-[0.1em] uppercase">
              Your certificate
            </p>
            <h3 className="mt-3 text-[30px] leading-[1.15] font-bold tracking-tight sm:text-[34px]">
              Pass 3 times in a row. Print the proof.
            </h3>
            <p className="text-muted mt-3 text-[17px] leading-7">
              When you pass the same challenge 3 times in a row, Jaguar gives you a certificate with
              your name, the account size and your trading days. Print it or save it as a PDF.
            </p>
          </div>
          <CertificateArt
            name="Your name"
            title="Certificate of readiness"
            text="for passing the FTMO 2-Step challenge rules on a $10,000 account 3 times in a row, without breaking a single rule. The patience and discipline of a funded trader."
            facts={[
              ["Account size", "$10,000"],
              ["Passes in a row", "3 of 3"],
              ["Tries in all", "5"],
              ["Trading days", "21"],
            ]}
            seal={["Ready", "3 of 3 passes"]}
            date="6 December 2026"
            id="JG-SAMPLE"
            fine="A sample. Practice with simulated money. Not affiliated with or endorsed by FTMO."
          />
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

// ---- Small drawings of the real screens (no icons, no 3D objects) ----

function Meter({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      <div className="bg-foreground/10 mt-1.5 h-2 rounded-full">
        <div className="bg-brand h-2 rounded-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function RulesArt() {
  return (
    <div className="space-y-3.5">
      <Meter label="Profit target" value="$640 of $1,000" pct={64} />
      <Meter label="Daily loss left" value="$310 of $500" pct={62} />
      <Meter label="Trading days" value="3 of 4" pct={75} />
    </div>
  );
}

function FeesArt() {
  const rows: [string, string, string][] = [
    ["Try 1", "Daily loss", "€89"],
    ["Try 2", "Max loss", "€89"],
    ["Try 3", "Passed", "€89"],
  ];
  return (
    <div className="text-[13.5px]">
      {rows.map(([t, r, f]) => (
        <div key={t} className="border-border flex justify-between border-b py-1.5">
          <span className="font-semibold">{t}</span>
          <span className="text-muted">{r}</span>
          <span className="tabular-nums">{f}</span>
        </div>
      ))}
      <div className="mt-2.5 flex justify-between">
        <span className="text-muted">FTMO 2-Step $10K at the firm: €267</span>
        <span className="font-bold">Here: €0</span>
      </div>
    </div>
  );
}

function ReadyArt() {
  return (
    <div>
      <div className="flex gap-2">
        {["Pass", "Pass", "Pass"].map((p, i) => (
          <span
            key={i}
            className="bg-brand flex h-12 flex-1 items-center justify-center rounded-xl text-[14px] font-bold text-white"
          >
            {p}
          </span>
        ))}
      </div>
      <p className="mt-3 flex justify-between text-[13.5px]">
        <span className="text-muted">FTMO 2-Step, $10,000</span>
        <span className="font-bold">Ready: 3 of 3</span>
      </p>
    </div>
  );
}

function RewardArt() {
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span className="text-muted">Your share</span>
        <span className="text-muted">Firm</span>
      </div>
      <div className="mt-1.5 flex h-9 overflow-hidden rounded-lg text-[13px] font-bold">
        <span className="bg-brand flex w-[80%] items-center px-3 text-white">80% · $512</span>
        <span className="bg-foreground/15 flex flex-1 items-center justify-center">$128</span>
      </div>
      <p className="text-muted mt-3 text-[13.5px]">Next reward in 6 days</p>
    </div>
  );
}
