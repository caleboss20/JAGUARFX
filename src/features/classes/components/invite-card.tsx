"use client";
/**
 * The class's invite code, on the one bright card: who it lets in, how long it
 * works, and a new one if it reached the wrong people. There is no link to copy
 * until students can really join.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { inviteEndsAt, type MentorClass } from "../class-rules";
import { shortDay, studentCount } from "./words";

export function InviteCard({
  cls,
  now,
  onNewCode,
}: {
  cls: MentorClass;
  now: number;
  /** Left out for the example class. */
  onNewCode?: () => void;
}) {
  const endsAt = inviteEndsAt(cls);
  const ended = endsAt !== null && now > endsAt;
  return (
    <div className="bg-brand text-brand-foreground flex flex-col justify-between gap-8 rounded-2xl p-6">
      <div>
        <p className="text-[18px] leading-snug font-bold">Invite your students</p>
        <p className="tabular mt-1.5 text-[13px] leading-snug font-medium">
          {cls.approveStudents ? "You approve each one." : "Anyone with the code gets in."} Up to{" "}
          {studentCount(cls.maxStudents)}.
        </p>
      </div>
      <div>
        <p
          className={cn(
            "font-display tabular text-[30px] leading-none font-bold tracking-tight",
            ended && "line-through",
          )}
        >
          {cls.code}
        </p>
        <p className="tabular mt-2 text-[13px] font-medium">
          {endsAt === null
            ? "Works until you change it"
            : `${ended ? "Ended" : "Works until"} ${shortDay(endsAt, cls.timeZone)}`}
        </p>
        {onNewCode && <NewCode onNewCode={onNewCode} />}
        <p className="bg-surface text-foreground mt-5 rounded-xl px-3.5 py-3 text-[13px] leading-snug">
          Students can&apos;t join yet. Your WhatsApp link will appear here when they can.
        </p>
      </div>
    </div>
  );
}

/** Asks first: the old code stops for everyone who hasn't joined. */
function NewCode({ onNewCode }: { onNewCode: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="mt-3 text-[13px] font-medium underline underline-offset-2"
      >
        Get a new code
      </button>
    );
  return (
    <div className="mt-3 text-[13px] leading-snug font-medium">
      <p>The old code stops working. Students already in stay in.</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="secondary"
          onClick={() => {
            onNewCode();
            setAsking(false);
          }}
        >
          Make a new code
        </Button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="underline underline-offset-2"
        >
          Keep this one
        </button>
      </div>
    </div>
  );
}
