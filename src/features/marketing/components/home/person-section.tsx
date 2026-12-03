/**
 * "Made for real people": a real person in the middle (studio portrait in a
 * rounded card, EquityEdge-style)
 * and four things Jaguar does for beginners on either side.
 *
 * Photo: Bonald Patrick on Pexels (free licence, edits allowed). The call on
 * her phone's screen was replaced with a plain Jaguar screen; we don't show
 * Jaguar running on a phone because it isn't a phone app (yet).
 *
 * Server Component, no JavaScript.
 */
import Image from "next/image";
import { BookOpen, ListChecks, MessageCircleHeart, Sliders } from "lucide-react";
import { Container } from "@/components/layout/container";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./parts";

const LEFT = [
  {
    icon: BookOpen,
    title: "Plain English, everywhere",
    text: "Every number has a short explanation. No jargon you have to look up.",
  },
  {
    icon: ListChecks,
    title: "Plans to start from",
    text: "Ready-made plans show beginners exactly what to look for on the chart.",
  },
] as const;

const RIGHT = [
  {
    icon: Sliders,
    title: "Your rules, your way",
    text: "Set any limit you like. Lock it, or just get a warning. You stay in charge.",
  },
  {
    icon: MessageCircleHeart,
    title: "A journal that coaches",
    text: "After each trade, Jaguar tells you what happened and what to try next time.",
  },
] as const;

export function PersonSection() {
  return (
    <section className="py-24 md:py-32">
      <Container>
        <SectionHeading intro="Jaguar was built for people starting out, not for Wall Street.">
          Made for <span className="dim">real</span> people
        </SectionHeading>

        <div className="mx-auto mt-16 grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_minmax(0,430px)_1fr] lg:gap-10">
          <Points items={LEFT} className="lg:text-right" iconRight />

          <div className="relative mx-auto w-full max-w-[430px]">
            <div className="border-foreground/[0.06] bg-surface overflow-hidden rounded-[2rem] border">
              <Image
                src="/home/person.webp"
                alt="A smiling trader holding up her phone"
                width={1000}
                height={1292}
                sizes="(min-width: 1024px) 430px, 90vw"
                className="block h-auto w-full"
              />
            </div>
          </div>

          <Points items={RIGHT} />
        </div>
      </Container>
    </section>
  );
}

function Points({
  items,
  className,
  iconRight,
}: {
  items: readonly { icon: typeof BookOpen; title: string; text: string }[];
  className?: string;
  iconRight?: boolean;
}) {
  return (
    <ul className={cn("grid gap-10 sm:grid-cols-2 lg:grid-cols-1 lg:gap-16", className)}>
      {items.map((p) => (
        <li key={p.title}>
          <span
            className={cn(
              "bg-brand/10 text-brand grid size-11 place-items-center rounded-xl",
              iconRight && "lg:ml-auto",
            )}
          >
            <p.icon className="size-5" aria-hidden />
          </span>
          <h3 className="mt-5 text-xl font-semibold tracking-tight md:text-[22px]">{p.title}</h3>
          <p className="text-muted mt-2 text-[15px] leading-relaxed">{p.text}</p>
        </li>
      ))}
    </ul>
  );
}
