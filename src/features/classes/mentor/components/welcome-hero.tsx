"use client";
/**
 * The top of the mentor's welcome page: why they would teach here, before any
 * form (the founder's reference, 18 Dec 2026). The words stand on the left; on
 * the right, photos and coloured cards in three uneven columns:
 *
 *   [ a mentor, waving ]   [ card             ]   [ a trader ]
 *   [ card             ]   [ a student, waving ]  [ tall card ]
 *
 * The mentor and the student wave at each other's screens, which is the whole
 * idea in one look. They are models, so each photo says what the person stands
 * for and never a name, a result or a "verified" mark: nothing here may look
 * like a real user (docs/design-refs/photo-credits.md).
 */
import Image from "next/image";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * What a class can be about. Each of these really is in Jaguar (market/symbols.ts,
 * trade-rules.ts). Gold is left out while it is switched off there.
 */
const TEACH = ["Forex", "Crypto", "London", "New York", "Asia"];

export function WelcomeHero({
  onStart,
  onExample,
}: {
  onStart: () => void;
  onExample: () => void;
}) {
  return (
    <section>
      <div className="grid gap-10 @4xl:grid-cols-[1fr_1.35fr] @4xl:gap-8">
        <div className="flex flex-col justify-between gap-10">
          <h1 className="font-display text-[44px] leading-[1.04] font-medium tracking-tight @4xl:text-[54px]">
            See every student trade, as it happens.
          </h1>
          <div>
            <p className="text-muted max-w-sm text-[15.5px] leading-relaxed">
              Who is in a trade right now? How much are they risking? Are they following your rules?
              Jaguar checks each one for you, while there is still time to help.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button
                onClick={onStart}
                className="h-13 rounded-full pr-2 pl-6 text-[15.5px] font-semibold"
              >
                Create a class
                <span className="text-brand-ink ml-1 grid size-9 place-items-center rounded-full bg-white">
                  <Arrow />
                </span>
              </Button>
              <Button
                variant="ghost"
                onClick={onExample}
                className="text-foreground h-13 px-3 text-[15px] underline underline-offset-4"
              >
                See an example
              </Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[1.2fr_1fr_0.85fr] gap-3">
          <div className="flex flex-col gap-3">
            <Photo
              src="/class/welcome-mentor.webp"
              alt="A mentor waving at a student on a laptop"
              role="The mentor"
              does="Teaches live"
              className="h-[250px] object-[40%_20%]"
              first
            />
            <Card className="bg-tint-violet h-[168px] justify-between" shape={<Wedge />}>
              <p className="text-[18px] leading-tight font-medium">
                Are they following your rules?
              </p>
              <p className="text-[12.5px] leading-snug">
                Every trade is checked the moment it reaches you, and a broken rule comes first.
              </p>
            </Card>
          </div>
          <div className="flex flex-col gap-3">
            <Card className="bg-tint-sky h-[190px] justify-between" shape={<Disc />}>
              <p className="text-[18px] leading-tight font-medium">From anywhere</p>
              <p className="text-[12.5px] leading-snug">
                One link and one code. Your students learn from home, on their own time zone.
              </p>
            </Card>
            <Photo
              src="/class/welcome-student.webp"
              alt="A student waving at a laptop from home"
              role="The student"
              does="Practises"
              className="h-[228px] object-[55%_30%]"
            />
          </div>
          <div className="flex flex-col gap-3">
            <Photo
              src="/class/welcome-trader.webp"
              alt="A young trader with glasses"
              role="The trader"
              does="Follows the plan"
              className="h-[178px]"
            />
            <Card className="bg-brand text-brand-foreground h-[240px] justify-end" shape={<Arcs />}>
              <p className="text-[18px] leading-[1.2] font-semibold">
                No more asking for screen&shy;shots.
              </p>
            </Card>
          </div>
        </div>
      </div>

      <div className="mt-10">
        <p className="text-muted text-center text-[13.5px]">Teach what you already trade</p>
        <ul className="bg-surface-raised mt-4 flex flex-wrap items-center justify-around gap-x-8 gap-y-3 rounded-2xl px-8 py-6">
          {TEACH.map((name) => (
            <li key={name} className="font-display text-[20px] font-semibold tracking-tight">
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A portrait with a small label on its corner: who this stands for, and what they do. */
function Photo({
  src,
  alt,
  role,
  does,
  className,
  first = false,
}: {
  src: string;
  alt: string;
  role: string;
  does: string;
  /** Its height, and which part of the photo to keep. */
  className: string;
  /** The largest one is loaded ahead, so the page doesn't open with a hole. */
  first?: boolean;
}) {
  return (
    <figure className="relative overflow-hidden rounded-2xl">
      <Image
        src={src}
        alt={alt}
        width={400}
        height={400}
        preload={first}
        className={cn("w-full object-cover", className)}
      />
      {/* White in both themes: it lies on a photo, not on the page */}
      <figcaption className="absolute bottom-2.5 left-0 rounded-r-full bg-white py-1.5 pr-4 pl-3 text-[12px] leading-tight text-black">
        <span className="block font-semibold">{role}</span>
        <span className="block opacity-60">{does}</span>
      </figcaption>
    </figure>
  );
}

/** A coloured card with one plain shape behind its words. */
function Card({
  className,
  shape,
  children,
}: {
  className: string;
  shape: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "text-tint-ink relative isolate flex flex-col overflow-hidden rounded-2xl p-4",
        className,
      )}
    >
      <span aria-hidden className="absolute inset-0 -z-10">
        {shape}
      </span>
      {children}
    </div>
  );
}

const Disc = () => (
  <span className="absolute -top-8 -right-8 size-32 rounded-full bg-black/[0.07]" />
);

const Wedge = () => (
  <svg viewBox="0 0 200 168" preserveAspectRatio="none" className="size-full">
    <path d="M200 0v150L96 70Q88 62 98 54L168 0Z" fill="black" opacity="0.07" />
  </svg>
);

const Arcs = () => (
  <span className="absolute top-5 -right-10 block size-28 rounded-full border-[14px] border-white/25">
    <span className="absolute inset-3 block rounded-full border-[14px] border-white/20" />
  </span>
);

const Arrow = () => (
  <svg viewBox="0 0 18 12" className="w-[18px]" fill="none" stroke="currentColor" aria-hidden>
    <path d="M1 6h15M11 1l5 5-5 5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
