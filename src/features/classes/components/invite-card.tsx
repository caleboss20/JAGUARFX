"use client";
/**
 * How students get in, on the one bright card: Jaguar's own link and a code.
 * They need both, so a link that leaks is not enough by itself. Either one
 * reaching the wrong people is fixed by making both new.
 */
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { joinLink } from "../class-places";
import { inviteEndsAt, type MentorClass } from "../class-rules";
import { shortDay, studentCount } from "./words";

const never = () => () => {};
/** This site's address, known only in the browser. */
const useOrigin = () =>
  useSyncExternalStore(
    never,
    () => window.location.origin,
    () => "",
  );

export function InviteCard({
  cls,
  now,
  onNewInvite,
}: {
  cls: MentorClass;
  now: number;
  /** Left out for the example classes. */
  onNewInvite?: () => void;
}) {
  const link = joinLink(useOrigin(), cls.linkToken);
  const endsAt = inviteEndsAt(cls);
  const ended = endsAt !== null && now > endsAt;
  return (
    <div className="bg-brand text-brand-foreground flex flex-col justify-between gap-6 rounded-2xl p-6">
      <div>
        <p className="text-[18px] leading-snug font-bold">Invite your students</p>
        <p className="tabular mt-1.5 text-[13px] leading-snug font-medium">
          Send the link, then give them the code yourself. They need both.
        </p>
      </div>
      {cls.linkToken && (
        <div className="space-y-4">
          <Share name="link" value={link}>
            <span className="block truncate text-[13.5px] font-semibold">
              {link.replace(/^https?:\/\//, "")}
            </span>
          </Share>
          <Share name="code" value={cls.code}>
            <span
              className={cn(
                "font-display tabular block text-[26px] leading-none font-bold tracking-tight",
                ended && "line-through",
              )}
            >
              {cls.code}
            </span>
          </Share>
        </div>
      )}
      <div>
        {cls.linkToken && (
          <p className="tabular text-[13px] leading-snug font-medium">
            {endsAt === null
              ? "Both work until you change them"
              : `${ended ? "Both ended" : "Both work until"} ${shortDay(endsAt, cls.timeZone)}`}
            . {cls.approveStudents ? "You approve each student." : "Anyone with both gets in."} Up
            to {studentCount(cls.maxStudents)}.
          </p>
        )}
        {onNewInvite &&
          (cls.linkToken ? (
            <NewInvite onNewInvite={onNewInvite} />
          ) : (
            <Button variant="secondary" onClick={onNewInvite}>
              Make the link and code
            </Button>
          ))}
      </div>
    </div>
  );
}

/** One thing to pass on, with a button that copies it. */
function Share({
  name,
  value,
  children,
}: {
  name: string;
  value: string;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed"); // the browser said no: they can still select it
    }
  };
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0 flex-1 select-all">{children}</div>
      <button
        type="button"
        onClick={copy}
        aria-live="polite"
        className="shrink-0 text-[13px] font-semibold underline underline-offset-2"
      >
        {state === "copied" ? "Copied" : state === "failed" ? "Select it" : `Copy ${name}`}
      </button>
    </div>
  );
}

/** Asks first: the old link and code stop for everyone who hasn't joined. */
function NewInvite({ onNewInvite }: { onNewInvite: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="mt-3 text-[13px] font-medium underline underline-offset-2"
      >
        Get a new link and code
      </button>
    );
  return (
    <div className="mt-3 text-[13px] leading-snug font-medium">
      <p>The old link and code stop working. Students already in stay in.</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="secondary"
          onClick={() => {
            onNewInvite();
            setAsking(false);
          }}
        >
          Make new ones
        </Button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="underline underline-offset-2"
        >
          Keep these
        </button>
      </div>
    </div>
  );
}
