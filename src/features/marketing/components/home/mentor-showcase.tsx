/**
 * Homepage: classes, where a mentor's students practise by the mentor's rules.
 * A photo in the middle, two things for mentors on its left and two for students
 * on its right (layout from the founder's reference, 19 Dec 2026).
 *
 * The reference shows customer reviews. Classes have no customers yet, so these
 * cards say what the app does, in our own words: no invented people, quotes or
 * numbers. Real mentors' words can take their place once they agree to it.
 *
 * Below them, what sets Jaguar apart: feedback on the student's own chart, shown from both sides
 * with the same trade. Real screenshots of the example class. "Within seconds" is LOOK_AGAIN_MS
 * in classes/shared/server/use-talk.ts; keep the two true to each other.
 * CLASSES_READY hides it together with the pages. Server Component.
 */
import Image from "next/image";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { addressOf } from "@/features/classes/shared/class-places";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { Screenshot, SectionHeading } from "./parts";

type Point = { title: string; text: string };

const MENTORS: Point[] = [
  {
    title: "Know who followed your rules",
    text: "Jaguar checks every class trade against the rules you set and marks what broke. No weekend spent on screenshots.",
  },
  {
    title: "Go back to the exact moment",
    text: "Open any class trade on the full chart, with its entry, stop and exit, and replay it candle by candle.",
  },
];
const STUDENTS: Point[] = [
  {
    title: "Rules that hold when you're tempted",
    text: "When your mentor makes a rule a must, an order that breaks it isn't placed. You learn the habit before real money.",
  },
  {
    title: "Your practice, your choice",
    text: "Live prices and paper money. You decide if your mentor sees a trade while it runs, and your own practice stays private.",
  },
];

const SCREENS = [
  {
    src: "/home/app/class-mentor.webp",
    alt: "A mentor looking at a student's EUR/USD trade on its chart, with a numbered pin on the entry and the words they wrote about it",
    who: "Your mentor pins words to the exact candle.",
    text: "Not a screenshot: your own chart, with your entry, stop, exit and every rule.",
  },
  {
    src: "/home/app/class-student.webp",
    alt: "The student's view of the same trade, with the mentor's words, and buttons to answer Got it or I have a question",
    who: "You read it on the same chart, within seconds.",
    text: "Answer with one tap, or say you have a question.",
  },
];

export function MentorShowcase() {
  if (!CLASSES_READY) return null;
  return (
    <section id="mentors" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Mentors set the assignments and the rules. Students trade them on live prices with paper money. Both see what to work on next.">
          Learn with a mentor. <span className="dim">Or be one.</span>
        </SectionHeading>
        <div className="mx-auto mt-14 grid max-w-6xl gap-4 md:grid-cols-2 lg:grid-cols-[1fr_1.1fr_1fr]">
          <Points who="For mentors" points={MENTORS} />
          <div className="relative isolate order-first flex min-h-[480px] flex-col justify-end overflow-hidden rounded-3xl p-7 text-white md:col-span-2 lg:order-none lg:col-span-1">
            <Image
              src="/class/mentor-call.webp"
              alt="A mentor at home, talking to a student on a laptop video call"
              fill
              sizes="(min-width: 1024px) 420px, 100vw"
              className="-z-20 object-cover object-[72%_center]"
            />
            {/* Dark enough at the bottom for white words, whatever the photo does there. */}
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/55 via-40% to-transparent to-75%"
            />
            <h3 className="text-[26px] leading-tight font-semibold tracking-tight">
              Your students, practising your way
            </h3>
            <p className="mt-2 text-[15px] leading-relaxed text-white/85">
              Create a class, choose your rules, and send students a link and a code.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <ButtonLink href={addressOf({ at: "teach" })} className="h-11 px-6 font-semibold">
                Become a mentor
              </ButtonLink>
              <ButtonLink
                href="/class"
                className="h-11 bg-white/15 px-5 text-white hover:bg-white/25"
              >
                Join a class
              </ButtonLink>
            </div>
          </div>
          <Points who="For students" points={STUDENTS} />
        </div>
        <h3 className="mt-20 text-center text-[28px] leading-tight font-semibold tracking-tight text-balance md:text-[36px]">
          Feedback on the chart, not in a chat
        </h3>
        <div className="mx-auto mt-10 grid max-w-6xl gap-x-6 gap-y-10 lg:grid-cols-2">
          {SCREENS.map((s) => (
            <figure key={s.src}>
              <Screenshot src={s.src} alt={s.alt} sizes="(min-width: 1024px) 570px, 92vw" />
              <figcaption className="text-muted mt-4 text-[15px] leading-relaxed">
                <span className="text-foreground font-semibold">{s.who}</span> {s.text}
              </figcaption>
            </figure>
          ))}
        </div>
        <figure className="mx-auto mt-14 max-w-6xl">
          <Screenshot
            src="/home/app/class-compare.webp"
            alt="A student comparing their losing EUR/USD trade with their mentor's corrected version on one chart: minus 1R against plus 2R"
            sizes="(min-width: 1152px) 1150px, 92vw"
          />
          <figcaption className="text-muted mt-4 text-[15px] leading-relaxed">
            <span className="text-foreground font-semibold">
              Then see the trade you could have taken.
            </span>{" "}
            Your mentor redraws it on your chart. Switch between yours, theirs and both, and see
            what each one would have made.
          </figcaption>
        </figure>
        <p className="text-muted mt-6 text-center text-[13px]">
          Screens from Jaguar&apos;s example class. The people in it are made up.
        </p>
      </Container>
    </section>
  );
}

const Points = ({ who, points }: { who: string; points: Point[] }) => (
  <div className="grid auto-rows-fr gap-4">
    {points.map((p) => (
      <div key={p.title} className="bg-surface flex flex-col rounded-3xl p-7">
        <h3 className="text-[20px] leading-tight font-semibold tracking-tight">{p.title}</h3>
        <p className="text-muted mt-3 mb-6 text-[15px] leading-relaxed">{p.text}</p>
        <p className="text-brand-ink mt-auto text-[13px] font-semibold">{who}</p>
      </div>
    ))}
  </div>
);
