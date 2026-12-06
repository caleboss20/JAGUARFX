"use client";
/**
 * Homepage Challenges: the five things Jaguar gives you, as one row of step
 * tabs (the last is the certificate).
 * Click a step to see it: its words on the left, a piece of the real screen
 * on the right (step 1 is a real screenshot of a challenge on the trade
 * screen). No icons, no 3D objects (the founder's taste).
 */
import { useEffect, useState } from "react";

/** Each step shows this long on its own, until the visitor clicks one. */
const EVERY_MS = 6000;
import { cn } from "@/lib/utils";
import { CertificateArt } from "@/features/challenge/components/certificate";

const STEPS = [
  {
    title: "The firm's exact rules",
    text: "Targets, daily and max loss, minimum days, leverage and news rules, even the time the firm's day starts. Copied from each firm's own pages, and dated.",
    art: <RulesArt />,
  },
  {
    title: "Fees counted, never charged",
    text: "Each try shows the fee you'd have paid the firm, so you feel what failing really costs. Here, it costs nothing.",
    art: <FeesArt />,
  },
  {
    title: "Know when you're ready",
    text: "Pass the same challenge 3 times in a row and you're ready. Fail, and Jaguar shows which rule keeps ending your tries.",
    art: <ReadyArt />,
  },
  {
    title: "Rewards every 14 days",
    text: "Once you reach the funded stage, practise taking your share every 14 days, the way the firm pays out. It's practice money: Jaguar pays nothing out. The balance goes back to the start, like at the firm.",
    art: <RewardArt />,
  },
  {
    title: "Your certificate",
    text: "Pass the same challenge 3 times in a row and Jaguar gives you a certificate with your name, the account size and your trading days. Print it or save it as a PDF.",
    art: <CertificateSample />,
  },
];

export function ChallengeSteps() {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(() => setAt((a) => (a + 1) % STEPS.length), EVERY_MS);
    return () => window.clearTimeout(t);
  }, [at, auto]);
  const step = STEPS[at];
  return (
    <div className="mx-auto mt-5 max-w-5xl">
      <style>{`@keyframes step-fill { from { width: 0 } to { width: 100% } }`}</style>
      <div
        role="tablist"
        aria-label="What you get"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        {STEPS.map((s, i) => (
          <button
            key={s.title}
            type="button"
            role="tab"
            id={`challenge-step-${i}`}
            aria-selected={i === at}
            aria-controls="challenge-step-panel"
            onClick={() => {
              setAt(i);
              setAuto(false);
            }}
            className={cn(
              "relative overflow-hidden rounded-2xl border p-5 text-left transition-colors",
              i === at ? "border-brand bg-surface" : "border-border bg-surface/50 hover:bg-surface",
            )}
          >
            <span
              className={cn(
                "block text-[13px] font-semibold tracking-[0.08em]",
                i === at ? "text-brand" : "text-muted",
              )}
            >
              STEP {String(i + 1).padStart(2, "0")}
            </span>
            <span className="mt-1.5 block text-[16px] leading-snug font-semibold tracking-[-0.01em]">
              {s.title}
            </span>
            {auto && i === at && (
              <span
                key={at}
                aria-hidden
                className="bg-brand absolute bottom-0 left-0 h-[3px]"
                style={{ animation: `step-fill ${EVERY_MS}ms linear forwards` }}
              />
            )}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="challenge-step-panel"
        aria-labelledby={`challenge-step-${at}`}
        className="border-border bg-surface mt-3 grid items-center gap-8 rounded-3xl border p-8 sm:p-10 lg:grid-cols-2"
      >
        <div>
          <p className="text-brand text-[13px] font-semibold tracking-[0.08em]">
            STEP {String(at + 1).padStart(2, "0")} OF {STEPS.length}
          </p>
          <h3 className="mt-3 text-[30px] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[36px]">
            {step.title}
          </h3>
          <p className="text-muted mt-4 text-[16px] leading-7">{step.text}</p>
          <div className="mt-6 flex gap-2">
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === at ? "bg-brand w-8" : "bg-foreground/15 w-3",
                )}
              />
            ))}
          </div>
        </div>
        <div>{step.art}</div>
      </div>
    </div>
  );
}

// ---- Pieces of the real screens ----

function Frame({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="border-border bg-background overflow-hidden rounded-2xl border">
      <p className="border-border text-muted border-b px-5 py-3 text-[12px] font-semibold tracking-[0.06em] uppercase">
        {title}
      </p>
      <div className="p-5">{children}</div>
    </div>
  );
}

function RulesArt() {
  return (
    <figure className="border-border overflow-hidden rounded-2xl border">
      {/* eslint-disable-next-line @next/next/no-img-element -- small, already sized */}
      <img
        src="/images/challenges/trade-ftmo.jpg"
        alt="Jaguar's trade screen during an FTMO 2-Step challenge: profit target, trading days and loss limits above the chart"
        width={800}
        height={500}
        loading="lazy"
        className="block aspect-[16/10] w-full object-cover object-top"
      />
    </figure>
  );
}

function FeesArt() {
  const rows: [string, string, string][] = [
    ["Try 1", "Failed: daily loss", "€89"],
    ["Try 2", "Failed: max loss", "€89"],
    ["Try 3", "Passed", "€89"],
  ];
  return (
    <Frame title="Your tries · FTMO 2-Step $10K">
      <table className="w-full text-[15px]">
        <tbody className="divide-border divide-y">
          {rows.map(([t, r, f]) => (
            <tr key={t}>
              <td className="py-2.5 font-semibold">{t}</td>
              <td className="text-muted py-2.5">{r}</td>
              <td className="py-2.5 text-right tabular-nums">{f}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-border mt-3 flex items-end justify-between border-t pt-4">
        <div>
          <p className="text-muted text-[12px]">At the firm</p>
          <p className="text-[22px] font-semibold tabular-nums">€267</p>
        </div>
        <div className="text-right">
          <p className="text-muted text-[12px]">Here</p>
          <p className="text-brand text-[22px] font-semibold tabular-nums">€0</p>
        </div>
      </div>
    </Frame>
  );
}

function ReadyArt() {
  const tries = ["Failed", "Passed", "Passed", "Passed"];
  return (
    <Frame title="Your readiness · FTMO 2-Step">
      <div className="flex items-end justify-between">
        <p className="text-[40px] leading-none font-semibold tabular-nums">100%</p>
        <p className="text-brand text-[15px] font-semibold">Ready</p>
      </div>
      <div className="bg-foreground/10 mt-3 h-2 rounded-full">
        <div className="bg-brand h-2 w-full rounded-full" />
      </div>
      <ol className="mt-5 grid grid-cols-4 gap-2 text-center text-[13px]">
        {tries.map((t, i) => (
          <li
            key={i}
            className={cn(
              "rounded-lg border py-2",
              t === "Passed" ? "border-brand/60 font-semibold" : "border-border text-muted",
            )}
          >
            <span className="text-muted block text-[11px]">Try {i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <p className="text-muted mt-4 text-[13px]">3 passes in a row. Certificate unlocked.</p>
    </Frame>
  );
}

function RewardArt() {
  return (
    <Frame title="Funded · FTMO $10K">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-muted text-[12px]">Profit since last reward</p>
          <p className="text-[34px] leading-tight font-semibold tabular-nums">$640</p>
        </div>
        <p className="text-muted text-right text-[13px]">
          Ready in
          <span className="text-foreground block text-[18px] font-semibold">6 days</span>
        </p>
      </div>
      <div className="mt-4 flex h-10 overflow-hidden rounded-lg text-[14px] font-semibold">
        <span className="bg-brand flex w-[80%] items-center px-3 text-white">You 80% · $512</span>
        <span className="bg-foreground/15 flex flex-1 items-center justify-center">$128</span>
      </div>
      <p className="text-muted mt-3 text-[13px]">Then the balance goes back to $10,000.</p>
    </Frame>
  );
}

function CertificateSample() {
  return (
    <CertificateArt
      name="Your name"
      title="Certificate of readiness"
      text="for passing the FTMO 2-Step challenge rules on a $10,000 account 3 times in a row, without breaking a single rule. The patience and discipline of a funded trader."
      facts={[
        ["Account size", "$10,000"],
        ["Passes in a row", "3 of 3"],
        ["Tries in all", "4"],
        ["Trading days", "21"],
      ]}
      seal={["Ready", "3 of 3 passes"]}
      date="6 December 2026"
      id="JG-SAMPLE"
      fine="A sample. Practice with simulated money. Not affiliated with or endorsed by FTMO."
    />
  );
}
