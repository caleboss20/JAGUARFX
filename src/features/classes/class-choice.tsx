"use client";
/**
 * The first Class page for someone who neither teaches nor joined a class: are
 * you learning with a mentor, or teaching? Students used to land on the mentor's
 * welcome page, which said nothing to them. Choosing locks nothing: one person
 * can do both.
 */
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { addressOf } from "./shared/class-places";
import { JoinByLink } from "./student/components/join-by-link";

/** @param problem why Jaguar couldn't find out which classes they joined, in plain words */
export function ClassChoice({ problem }: { problem: string | null }) {
  const [isJoining, setIsJoining] = useState(false);
  return (
    <div className="@container mx-auto max-w-5xl pb-6">
      <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight">
        Learn with a mentor, or teach
      </h1>
      <p className="text-muted mt-2 max-w-xl text-[15px] leading-relaxed">
        A class is a mentor and their students, practising together with paper money.
      </p>
      {problem && (
        <p role="alert" className="text-brand-ink mt-3 text-[13.5px] font-medium">
          {problem}
        </p>
      )}
      {isJoining && (
        <div className="mt-6">
          <JoinByLink onClose={() => setIsJoining(false)} />
        </div>
      )}
      <div className="mt-6 grid gap-5 @2xl:grid-cols-2">
        <Choice
          title="I'm a student"
          text="Your mentor sends you a link and a code. See what to practise, and find out which rules you kept."
          picture={
            <div className="bg-brand relative h-full overflow-hidden">
              <Image
                src="/home/trader.webp"
                alt="A smiling trader holding a phone"
                fill
                sizes="480px"
                // Taller than the picture area: cut above the waist, where the photo fades out.
                className="top-5! h-[140%]! object-contain object-top"
              />
            </div>
          }
        >
          <Button onClick={() => setIsJoining(true)} className="h-11 px-6 font-semibold">
            Join a class
          </Button>
          <ButtonLink
            href={addressOf({ at: "learning", example: true })}
            variant="secondary"
            className="h-11 px-5"
          >
            See an example
          </ButtonLink>
        </Choice>
        <Choice
          title="I'm a mentor"
          text="Create a class with your own rules. Jaguar shows you who practised, who broke a rule and who hasn't started."
          picture={
            <Image
              src="/class/mentor-call.webp"
              alt="A mentor at home, talking to a student on a laptop video call"
              fill
              sizes="480px"
              className="object-cover"
            />
          }
        >
          <ButtonLink href={addressOf({ at: "teach" })} className="h-11 px-6 font-semibold">
            Teach a class
          </ButtonLink>
        </Choice>
      </div>
    </div>
  );
}

/** One of the two big cards: a picture, who it is for, and its buttons. */
function Choice({
  title,
  text,
  picture,
  children,
}: {
  title: string;
  text: string;
  picture: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-surface-raised flex flex-col overflow-hidden rounded-2xl">
      <div className="relative h-64">{picture}</div>
      <div className="flex flex-1 flex-col p-6">
        <h2 className="font-display text-[26px] font-semibold tracking-tight">{title}</h2>
        <p className="text-muted mt-2 mb-5 text-[14.5px] leading-relaxed">{text}</p>
        <div className="mt-auto flex flex-wrap gap-2">{children}</div>
      </div>
    </section>
  );
}
