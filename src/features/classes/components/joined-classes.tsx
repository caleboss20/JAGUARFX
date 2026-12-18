"use client";
/**
 * The classes you are a student in, with a way out. It sits above the mentor's
 * own dashboard, because one person can be both. Nothing shows when there are none.
 */
import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/features/auth/auth-store";
import { cn } from "@/lib/utils";
import { joinedClasses, leaveClass, wordsOf } from "../class-server";
import type { JoinedClass } from "../joining";
import { AskFirst } from "./ask-first";
import { FLAT_CARD } from "./figures";

export function JoinedClasses() {
  const signedIn = !!useAccount();
  const [joined, setJoined] = useState<JoinedClass[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  // Quiet when it fails: most people on this page are mentors and joined nothing.
  const look = useCallback(() => joinedClasses().then(setJoined, () => {}), []);
  useEffect(() => {
    if (signedIn) void look();
  }, [signedIn, look]);
  if (!signedIn || joined.length === 0) return null;

  const leave = async (id: string) => {
    try {
      await leaveClass(id);
      setProblem(null);
      await look();
    } catch (e) {
      setProblem(wordsOf(e));
    }
  };
  return (
    <section className={cn(FLAT_CARD, "mx-auto mb-6 w-full max-w-5xl p-6")}>
      <h2 className="text-[17px] font-semibold">Classes you joined</h2>
      <ul className="divide-border divide-y">
        {joined.map(({ id, status, settings }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0">
              <p dir="auto" className="truncate text-[14px] font-semibold">
                {settings.name}
              </p>
              <p className="text-muted text-[12.5px]">
                with <bdi>{settings.mentorName}</bdi>.{" "}
                {status === "waiting" ? "Waiting for your mentor to let you in." : "You're in."}
              </p>
            </div>
            <AskFirst
              action="Leave"
              label={`Leave ${settings.name}`}
              yes="Yes, leave"
              no="Stay"
              onYes={() => leave(id)}
            />
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="text-brand-ink mt-2 text-[13px] font-medium">
          {problem}
        </p>
      )}
    </section>
  );
}
