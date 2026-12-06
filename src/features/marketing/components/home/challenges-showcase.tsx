/**
 * Homepage: prop-firm challenges, laid out like the firms' own pages (one
 * heading, a picker for firm, challenge and size, one table of the rules),
 * then the five steps (rules, fees, readiness, rewards, certificate) as one
 * row of tabs. Every number comes from the app's presets.
 *
 * Server Component; the picker and the steps are client parts.
 * Firms named in plain text, no logos; "not affiliated".
 */
import { Container } from "@/components/layout/container";
import { SectionHeading } from "./parts";
import { ChallengePicker } from "./challenge-picker";
import { ChallengeSteps } from "./challenge-steps";

export function ChallengesShowcase() {
  return (
    <section id="challenges" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Equity Edge and FTMO, rule for rule, free on Jaguar. Practise as often as you need. When you're ready, you buy the real challenge from the firm itself, not from us.">
          Practise the challenge here, free.{" "}
          <span className="dim">Pass it before you pay a firm.</span>
        </SectionHeading>
        <ChallengePicker />
        <div className="mt-16">
          <ChallengeSteps />
        </div>
      </Container>
    </section>
  );
}
