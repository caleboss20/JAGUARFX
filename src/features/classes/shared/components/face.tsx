"use client";
/**
 * The round picture beside a person's name, used wherever a student or a mentor
 * is shown. Three things can show, in this order:
 *
 *   1. the profile photo they chose to show in this class (shared/server/faces.ts)
 *   2. for the example class, a picture from public/
 *   3. their initials
 *
 * The name always stands beside it as text, so the picture itself has no alt text.
 *
 * A student with a class trade open right now gets a small dot on the picture, like
 * "online" in a chat app, and `TradingNow` says it in words beside their name (the
 * founder, 19 Dec 2026). It needs nothing new from the database: the open trades are
 * the ones the student lets the mentor see while they run (student/live-choice.ts).
 * Green here, as the founder asked, though green otherwise means profit: the words
 * "Trading now" always stand beside it, so it can't be read as a win.
 */
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Student } from "../rules/class-rules";

/** "London Session Class" is LS. */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();

/** Has a class trade open now, as far as the mentor can see. */
export const isTrading = (student: Student) => (student.open?.length ?? 0) > 0;

/** A student's picture, or their initials, with the dot while they are trading. */
export function Face({ student, className }: { student: Student; className?: string }) {
  if (!isTrading(student)) return <Picture student={student} className={className} />;
  return (
    <span className="relative inline-flex shrink-0">
      <Picture student={student} className={className} />
      <span
        aria-hidden
        className="bg-profit ring-surface absolute right-0 bottom-0 size-[26%] min-h-2 min-w-2 rounded-full ring-2"
      />
    </span>
  );
}

/** "Trading now" beside a name, while they are. Nothing otherwise. */
export function TradingNow({ student, className }: { student: Student; className?: string }) {
  if (!isTrading(student)) return null;
  return (
    <span
      className={cn(
        "text-profit inline-flex items-center gap-1.5 text-[12px] font-semibold",
        className,
      )}
    >
      <span aria-hidden className="bg-profit size-1.5 rounded-full" />
      Trading now
    </span>
  );
}

function Picture({ student, className }: { student: Student; className?: string }) {
  const { name, photo } = student;
  const [broken, setBroken] = useState<string | null>(null);
  // A photo someone took away since, or that can't load, leaves their initials.
  if (photo?.startsWith("http") && photo !== broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- already a few KB, from the photo storage
      <img
        src={photo}
        alt=""
        onError={() => setBroken(photo)}
        className={cn("size-10 shrink-0 rounded-full object-cover", className)}
      />
    );
  if (photo?.startsWith("/"))
    return (
      <Image
        src={photo}
        alt=""
        // The largest it is shown; sharper screens get a bigger copy by themselves.
        width={64}
        height={64}
        className={cn("size-10 shrink-0 rounded-full object-cover", className)}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "bg-foreground/10 text-foreground grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
