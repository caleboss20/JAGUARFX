/**
 * "How it works" on the mentor's welcome page: six cards joined by arrows, in
 * two rows. The first row is what the mentor sets up; the second is what
 * happens for every assignment, where Jaguar does the tracking.
 */
import { cn } from "@/lib/utils";

/**
 * A card without a border: a soft shadow lifts it off the light page. Shadows
 * don't show on a dark page, so there a lighter surface does the same job.
 */
export const LIFTED_CARD =
  "bg-surface dark:bg-surface-raised rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-10px_rgb(0_0_0/0.14)] dark:shadow-none";

type Step = { title: string; text: string };

const SET_UP: Step[] = [
  {
    title: "Create your class",
    text: "Give it a name and a starting balance. Students trade with paper money only.",
  },
  {
    title: "Invite your students",
    text: "Send them your class link and give them the code. They need both to get in.",
  },
  {
    title: "Set an assignment",
    text: "Live trades with your rules, or one past chart that everyone plays, so you can compare.",
  },
];

const FOLLOW: Step[] = [
  {
    title: "Students practise",
    text: "They trade in Jaguar. Each trade is counted and checked against your rules for you.",
  },
  {
    title: "Track every trade",
    text: "See a trade soon after it opens: what is at risk and any rule it breaks. Then how it ended.",
  },
  {
    title: "Help the right student",
    text: "Those who broke a rule come first, with the mistake most of the class is making.",
  },
];

export function HowItWorks() {
  return (
    <section className="mt-14">
      <h2 className="font-display text-[26px] font-semibold tracking-tight">How it works</h2>
      <StepRow label="Set it up" steps={SET_UP} from={1} />
      <StepRow label="Then follow every student" steps={FOLLOW} from={SET_UP.length + 1} />
    </section>
  );
}

function StepRow({ label, steps, from }: { label: string; steps: Step[]; from: number }) {
  return (
    <div className="mt-7">
      <h3 className="text-muted text-[14px] font-medium">{label}</h3>
      <ol start={from} className="mt-3 grid gap-12 @2xl:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className={cn(LIFTED_CARD, "relative p-6")}>
            <span className="text-brand-ink font-display tabular text-[28px] leading-none font-semibold">
              {from + i}
            </span>
            <p className="mt-4 text-[17px] font-semibold tracking-tight">{step.title}</p>
            <p className="text-muted mt-1.5 text-[14px] leading-relaxed">{step.text}</p>
            {i < steps.length - 1 && <ArrowToNext />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Sits in the gap (3rem) after a card: points down when stacked, right when side by side. */
function ArrowToNext() {
  return (
    <span
      aria-hidden
      className="text-brand absolute top-full left-1/2 grid size-12 -translate-x-1/2 place-items-center @2xl:top-1/2 @2xl:left-full @2xl:translate-x-0 @2xl:-translate-y-1/2"
    >
      <svg
        viewBox="0 0 32 12"
        className="w-8 rotate-90 @2xl:rotate-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M1 6h29M25 1l5 5-5 5" />
      </svg>
    </span>
  );
}
