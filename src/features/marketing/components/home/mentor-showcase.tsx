/**
 * Homepage: classes, where a mentor's students practise by the mentor's rules.
 * A photo in the middle, two things for mentors on its left and two for students
 * on its right (layout from the founder's reference, 19 Dec 2026).
 *
 * The reference shows customer reviews. Classes have no customers yet, so these
 * cards say what the app does, in our own words: no invented people, quotes or
 * numbers. Real mentors' words can take their place once they agree to it.
 *
 * Hidden with the rest of the classes until they go live (CLASSES_READY), so the
 * button never leads to a page that isn't there. Server Component.
 */
import Image from "next/image";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import { addressOf } from "@/features/classes/shared/class-places";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { SectionHeading } from "./parts";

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
