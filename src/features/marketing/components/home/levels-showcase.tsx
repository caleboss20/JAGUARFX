/**
 * Homepage: the three levels, Cub, Wild and Apex (the jaguar grows up).
 * Three cards with 3D objects rising out of them (public/home/3d/level*),
 * each saying in plain words what the level is, the money, what it asks of
 * you and how it locks. Below: why paper trading usually feels fake, and how
 * the levels fix it.
 *
 * Server Component; the cards' hover is the shared <Rise> client part.
 */
import {
  CalendarDays,
  Flame,
  GraduationCap,
  History,
  Landmark,
  MessageSquareText,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Rise, SectionHeading } from "./parts";

const LEVELS = [
  {
    art: "levelCub",
    n: "Level 1",
    name: "Cub",
    tagline: "Learn the moves",
    money: "$10 to $100,000 practice money",
    points: [
      {
        icon: MessageSquareText,
        text: "Every trade explained in plain words, even the ones that go wrong. Small accounts trade like a broker's cent account",
      },
      { icon: RotateCcw, text: "Reset any time. Mistakes here are how you learn" },
      { icon: NotebookPen, text: "Build your streak, your journal and your rules" },
    ],
    lock: "Never locks",
  },
  {
    art: "levelWild",
    n: "Level 2",
    name: "Wild",
    tagline: "Make it count",
    money: "$10 to $100,000, what you'd really deposit",
    points: [
      {
        icon: CalendarDays,
        text: "One Wild account, grown for months, like a real broker account",
      },
      { icon: History, text: "No reset, no top-up. A blown account stays on your record" },
      { icon: Flame, text: "Blow it and your streak starts again" },
    ],
    lock: "Locked from the first second",
  },
  {
    art: "levelApex",
    n: "Level 3",
    name: "Apex",
    tagline: "As real as it gets",
    money: "Exactly what you grew in Wild",
    points: [
      {
        icon: GraduationCap,
        text: "Graduate after 30 days in a row in Wild above your line, trading on at least 10 different days, ending at least 5% up. Your Wild money moves in, and new money comes only from a monthly deposit you set once",
      },
      {
        icon: ShieldCheck,
        text: "Training rules: type what you could lose before every order, 2% a trade, 5% a day, 15 minutes off after a loss, and a stop moved further shows you the cost first",
      },
      {
        icon: Landmark,
        text: "Like a real broker: orders take a second to fill, spreads widen around big news, a statement every month",
      },
    ],
    lock: "Locked from the first second",
  },
] as const;

export function LevelsShowcase() {
  return (
    <section id="levels" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Paper trading feels fake because the money is free. In Jaguar you grow up like a jaguar: learn as a Cub, prove yourself in Wild, earn Apex. Each level makes the money feel more real.">
          Cub, Wild, Apex. <span className="dim">Grow into real money.</span>
        </SectionHeading>

        <div className="mx-auto mt-10 grid max-w-6xl gap-x-4 gap-y-6 md:grid-cols-3">
          {LEVELS.map((l) => (
            <Rise
              key={l.name}
              art={l.art}
              artClass="left-8 right-auto h-[150px] md:h-[170px]"
              cardClass="h-auto min-h-[440px] flex-1 justify-start pt-28"
            >
              <span className="text-brand text-sm font-semibold tracking-wider">{l.n}</span>
              <h3 className="mt-2 text-[28px] leading-tight font-semibold tracking-tight">
                {l.name}
                <span className="text-muted ml-2 text-[16px] font-normal">{l.tagline}</span>
              </h3>
              <p className="mt-2 text-[15px] font-semibold">{l.money}</p>
              <ul className="mt-4 mb-6 space-y-2.5">
                {l.points.map((p) => (
                  <li
                    key={p.text}
                    className="text-muted flex gap-2.5 text-[14.5px] leading-relaxed"
                  >
                    <p.icon className="text-foreground mt-[3px] size-[18px] shrink-0" aria-hidden />
                    {p.text}
                  </li>
                ))}
              </ul>
              <span className="border-foreground/[0.08] mt-auto w-fit rounded-full border px-3 py-1 text-xs font-medium">
                {l.lock}
              </span>
            </Rise>
          ))}
        </div>

        <p className="text-muted mx-auto mt-10 max-w-2xl text-center text-[15px] leading-relaxed">
          Why it works: people take wild risks with money they didn&apos;t earn, and that&apos;s
          exactly why most paper traders crash on their first real account. In Jaguar the Apex money
          is earned, the record never forgets, and every rule says why it exists. Choose your level
          any time in Settings. Cub is always there to practise.
        </p>
      </Container>
    </section>
  );
}
