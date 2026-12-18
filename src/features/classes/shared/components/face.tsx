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

/** A student's picture, or their initials. */
export function Face({ student, className }: { student: Student; className?: string }) {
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
