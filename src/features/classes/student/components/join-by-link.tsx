"use client";
/**
 * "Invited by a mentor?" on the Class page: for a student who is already inside
 * Jaguar, such as one whose mentor said "make an account first". They paste the
 * link, and it opens the same page as clicking it would (join-page.tsx), so there
 * is one way to join and one place that explains it.
 *
 * It is one quiet line until it's opened. With `onClose` it starts open, for a page
 * that has its own button for it (class-choice.tsx).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { findLink, linkProblem } from "../../shared/server/joining";
import { FLAT_CARD } from "../../shared/components/figures";
import { Field } from "../../shared/components/form-field";

export function JoinByLink({ onClose }: { onClose?: () => void }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(!!onClose);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | undefined>(undefined);

  if (!isOpen)
    return (
      <p className="text-muted text-[14px]">
        Invited by a mentor?{" "}
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="text-foreground font-semibold underline underline-offset-2"
        >
          Join their class
        </button>
      </p>
    );
  return (
    <form
      noValidate
      className={cn(FLAT_CARD, "p-6")}
      onSubmit={(e) => {
        e.preventDefault();
        const link = findLink(text);
        // Only the secret part is used, so a pasted address can't lead to another site.
        if (link) router.push(`/join/${link}`);
        else setProblem(linkProblem(text));
      }}
    >
      <h2 className="text-[17px] font-semibold">Join a class</h2>
      <div className="mt-4 max-w-lg">
        <Field
          id="invite-link"
          label="The link your mentor sent you"
          hint="You'll see the class next, and type the code there."
          problem={problem}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(undefined);
          }}
        />
        <div className="mt-4 flex items-center gap-4">
          <Button type="submit" disabled={!text.trim()} className="h-10 px-5">
            See the class
          </Button>
          <button
            type="button"
            onClick={onClose ?? (() => setIsOpen(false))}
            className="text-[13px] font-medium underline underline-offset-2"
          >
            Close
          </button>
        </div>
      </div>
    </form>
  );
}
