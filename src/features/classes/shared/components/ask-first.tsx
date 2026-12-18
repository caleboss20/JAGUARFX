"use client";
/**
 * A quiet link that asks "are you sure?" before it does anything. For what is
 * hard to undo, such as leaving a class or removing a student. The window
 * itself is ask-dialog.tsx.
 */
import { useRef, type ComponentProps } from "react";
import { AskDialog } from "@/components/ui/ask-dialog";

export function AskFirst({
  action,
  disabled = false,
  ...question
}: {
  /** The words on the link. */
  action: string;
  disabled?: boolean;
} & Omit<ComponentProps<typeof AskDialog>, "ref">) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        // Starts with the words on screen, so saying them by voice finds the button.
        aria-label={`${action}: ${question.title}`}
        disabled={disabled}
        onClick={() => dialog.current?.showModal()}
        className="text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2 disabled:opacity-50"
      >
        {action}
      </button>
      <AskDialog ref={dialog} {...question} />
    </>
  );
}
