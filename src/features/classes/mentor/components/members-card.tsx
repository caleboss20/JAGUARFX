"use client";
/**
 * Who wants to join, and who is in. The mentor lets each student in or refuses
 * them, and can remove one later or change their mind.
 *
 * Those waiting come first and stay open, because they need an answer. The
 * others are folded away, so a class of 200 doesn't push the page down.
 * Removing asks first: the student stops seeing the class at once.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { wrongCodes } from "../../shared/server/class-server";
import type { Member } from "../../shared/server/joining";
import { useDecide } from "../use-decide";
import { AskFirst } from "../../shared/components/ask-first";
import { FLAT_CARD } from "../../shared/components/figures";
import { Face } from "../../shared/components/face";
import { shortDay, studentCount } from "../../shared/components/words";

/** One student mistyping is normal; from here it may be somebody guessing. */
const MANY_WRONG_CODES = 10;

/** Those who are waiting come first. The others are folded away until the mentor asks. */
export function MembersCard({
  classId,
  members,
  problem,
  onChanged,
}: {
  classId: string;
  members: Member[];
  /** What went wrong the last time Jaguar looked. */
  problem: string | null;
  /** Looks again, after a change. */
  onChanged: () => Promise<void>;
}) {
  const { failed, busy, choose } = useDecide(onChanged);
  const [wrong, setWrong] = useState(0);
  useEffect(() => {
    let here = true;
    wrongCodes(classId).then(
      (n) => here && setWrong(n),
      () => {}, // only a warning: the next look asks again
    );
    return () => {
      here = false;
    };
  }, [classId, members]);

  /** Longest waiting first. */
  const having = (status: Member["status"]) =>
    members.filter((m) => m.status === status).sort((a, b) => a.askedAt - b.askedAt);
  const [waiting, inside, refused] = [having("waiting"), having("in"), having("refused")];

  return (
    <section className={cn(FLAT_CARD, "p-6")}>
      <h2 className="tabular text-[17px] font-semibold">
        {waiting.length > 0
          ? `${studentCount(waiting.length)} ${waiting.length === 1 ? "wants" : "want"} to join`
          : "Joining"}
      </h2>
      {waiting.length === 0 && (
        <p className="text-muted mt-0.5 text-[13.5px]">
          Nobody is waiting. Students who ask show up here by themselves.
        </p>
      )}
      <ul className="divide-border divide-y">
        {waiting.map((m) => (
          <Row key={m.id} member={m} note={`Asked ${shortDay(m.askedAt)}`}>
            <Button className="h-9" disabled={busy} onClick={() => choose(m, true)}>
              Let in
            </Button>
            <Button
              variant="secondary"
              className="h-9"
              disabled={busy}
              onClick={() => choose(m, false)}
            >
              Refuse
            </Button>
          </Row>
        ))}
      </ul>
      {(failed ?? problem) && (
        <p role="alert" className="text-brand-ink mt-3 text-[13px] font-medium">
          {failed ?? problem}
        </p>
      )}
      {wrong >= MANY_WRONG_CODES && (
        <p className="tabular mt-3 text-[13px] leading-relaxed">
          {wrong} wrong codes were typed in the last day. If that surprises you, get a new link and
          code: the old ones stop at once.
        </p>
      )}
      {inside.length > 0 && (
        <Fold title={`${studentCount(inside.length)} in the class`}>
          {inside.map((m) => (
            <Row key={m.id} member={m}>
              <AskFirst
                action="Remove"
                title={`Remove ${m.name}?`}
                text="They won't see the class any more. You can let them back in later."
                yes="Yes, remove"
                no="Keep"
                disabled={busy}
                onYes={() => choose(m, false)}
              />
            </Row>
          ))}
        </Fold>
      )}
      {refused.length > 0 && (
        <Fold title={`${refused.length} refused or removed`}>
          {refused.map((m) => (
            <Row key={m.id} member={m}>
              <Button
                variant="secondary"
                className="h-9"
                disabled={busy}
                onClick={() => choose(m, true)}
              >
                Let in after all
              </Button>
            </Row>
          ))}
        </Fold>
      )}
    </section>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-border mt-4 border-t pt-4">
      <summary className="tabular cursor-pointer text-[13.5px] font-medium">{title}</summary>
      <ul className="divide-border mt-1 divide-y">{children}</ul>
    </details>
  );
}

function Row({ member, note, children }: { member: Member; note?: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <Face student={{ id: member.id, name: member.name, photo: member.photo, trades: [] }} />
        <div className="min-w-0">
          <p dir="auto" className="truncate text-[14px] font-semibold">
            {member.name}
          </p>
          {note && <p className="text-muted tabular text-[12.5px]">{note}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </li>
  );
}
