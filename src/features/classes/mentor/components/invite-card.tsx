"use client";
/**
 * How students get in, on the one bright card: Jaguar's own link and a code.
 * They need both, so a link that leaks is not enough by itself. Either one
 * reaching the wrong people is fixed by making both new.
 *
 * The card has three states: no invite on this device (a button makes one), an
 * invite that works, and one that ended or was replaced (crossed out). The link
 * and code come from this device's own memory (invites.ts), so the card asks the
 * database whether they still work before anyone sends them out.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addressOf, joinLink } from "../../shared/class-places";
import { lookAt } from "../../shared/server/class-server";
import { inviteEndsAt, type MentorClass } from "../../shared/rules/class-rules";
import type { Invite } from "../../shared/server/invites";
import { shortDay, studentCount } from "../../shared/components/words";
import { useRegistration } from "../use-registration";

const REGISTER = addressOf({ at: "register" });
/** The same limit as in the database (private.starter_students). */
const STARTER_STUDENTS = 5;

const never = () => () => {};
/** This site's address, known only in the browser. */
const useOrigin = () =>
  useSyncExternalStore(
    never,
    () => window.location.origin,
    () => "",
  );

/**
 * Before the first invite it offers to make one; after that it shows both, each with its own
 * copy button.
 */
export function InviteCard({
  cls,
  invite,
  now,
  canInvite,
  onNewInvite,
}: {
  cls: MentorClass;
  /** Missing until it is made, and on every device but the one that made it. */
  invite?: Invite;
  now: number;
  /** Students are kept on the server, so inviting them needs an account. */
  canInvite: boolean;
  /** Gives back what went wrong, or null. Left out for the example classes. */
  onNewInvite?: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Only once we know they didn't register: the database says no to an invite then.
  const { mentor } = useRegistration(canInvite && !!onNewInvite);
  const mustRegister = mentor === null;
  const isStarter = mentor?.standing === "starter";
  const most = isStarter ? Math.min(cls.maxStudents, STARTER_STUDENTS) : cls.maxStudents;
  const make = async () => {
    if (!onNewInvite) return;
    setBusy(true);
    setProblem(await onNewInvite());
    setBusy(false);
  };
  const link = joinLink(useOrigin(), invite?.link ?? "");
  const endsAt = invite ? inviteEndsAt(invite.madeAt, cls.inviteDays) : null;
  // Only the database knows when another device made a newer invite. The dead link itself is
  // kept, not a yes or no, so a new one on this card starts out fine.
  const [deadLink, setDeadLink] = useState<string | null>(null);
  const secret = invite?.link;
  useEffect(() => {
    if (!canInvite || !secret) return;
    let here = true;
    lookAt(secret).then(
      (found) => here && !found && setDeadLink(secret),
      () => {}, // no connection says nothing about the link
    );
    return () => {
      here = false;
    };
  }, [canInvite, secret]);
  const replaced = !!secret && deadLink === secret;
  const ended = replaced || (endsAt !== null && now > endsAt);
  return (
    <div className="bg-brand text-brand-foreground flex flex-col justify-between gap-6 rounded-2xl p-6">
      <div>
        <p className="text-[18px] leading-snug font-bold">Invite your students</p>
        <p className="tabular mt-1.5 text-[13px] leading-snug font-medium">
          Send the link, then give them the code yourself. They need both.
        </p>
      </div>
      {invite && (
        <div className="space-y-4">
          <Share name="link" value={link}>
            <span className="block truncate text-[13.5px] font-semibold">
              {link.replace(/^https?:\/\//, "")}
            </span>
          </Share>
          <Share name="code" value={invite.code}>
            <span
              className={cn(
                "font-display tabular block text-[26px] leading-none font-bold tracking-tight",
                ended && "line-through",
              )}
            >
              {invite.code}
            </span>
          </Share>
        </div>
      )}
      <div>
        {invite && replaced && (
          <p className="text-[13px] leading-snug font-medium">
            These no longer work: they ended, or you made new ones on another device.
          </p>
        )}
        {invite && !replaced && (
          <p className="tabular text-[13px] leading-snug font-medium">
            {endsAt === null
              ? "Both work until you change them"
              : `${ended ? "Both ended" : "Both work until"} ${shortDay(endsAt, cls.timeZone)}`}
            . {cls.approveStudents ? "You approve each student." : "Anyone with both gets in."} Up
            to {studentCount(most)}.
          </p>
        )}
        {onNewInvite && !canInvite && (
          <p className="text-[13px] leading-snug font-medium">Log in to invite students.</p>
        )}
        {onNewInvite &&
          canInvite &&
          (mustRegister ? (
            <>
              <p className="mb-3 text-[13px] leading-snug font-medium">
                First tell us who you are. It takes two minutes, and students are safer for it.
              </p>
              <ButtonLink href={REGISTER} variant="secondary">
                Register as a mentor
              </ButtonLink>
            </>
          ) : invite ? (
            <NewInvite onNewInvite={make} />
          ) : (
            <>
              <Button variant="secondary" disabled={busy} onClick={make}>
                {busy ? "One moment..." : "Make the link and code"}
              </Button>
              <p className="mt-3 text-[13px] leading-snug font-medium">
                They show only on the device that made them. New ones end any you made before.
              </p>
            </>
          ))}
        {isStarter && (
          <p className="mt-3 text-[13px] leading-snug font-medium">
            Starter mentors have up to {STARTER_STUDENTS} students.{" "}
            <Link href={REGISTER} className="underline underline-offset-2">
              Get verified for more
            </Link>
          </p>
        )}
        {problem && (
          <p role="alert" className="mt-3 text-[13px] leading-snug font-bold">
            {problem}
          </p>
        )}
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
