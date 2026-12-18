"use client";
/**
 * A quiet link that asks "are you sure?" in a window over the page before it
 * does anything. The window stops a slip: the rest of the page can't be clicked,
 * the safe answer has the focus, and Escape or a click outside changes nothing.
 */
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";

export function AskFirst({
  action,
  title,
  text,
  yes,
  no,
  disabled = false,
  onYes,
}: {
  action: string;
  /** The question, naming who or what it is about: "Leave London Session Class?" */
  title: string;
  /** What happens then, and how to undo it. */
  text: string;
  yes: string;
  no: string;
  disabled?: boolean;
  onYes: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        // Starts with the words on screen, so saying them by voice finds the button.
        aria-label={`${action}: ${title}`}
        disabled={disabled}
        onClick={() => {
          dialog.current?.showModal();
          safe.current?.focus(); // the browser would pick the first button, the risky one
        }}
        className="text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2 disabled:opacity-50"
      >
        {action}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        aria-describedby={textId}
        // A click on the dark backdrop counts as a click on the dialog itself.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="bg-surface text-foreground m-auto w-[min(440px,calc(100vw-2rem))] rounded-3xl p-0 backdrop:bg-black/50"
      >
        <div className="p-7">
          <h2
            id={titleId}
            dir="auto"
            className="font-display text-[24px] leading-tight font-semibold tracking-tight"
          >
            {title}
          </h2>
          <p id={textId} className="text-muted mt-2 text-[14.5px] leading-relaxed">
            {text}
          </p>
          <div className="mt-7 flex justify-end gap-2">
            <Button
              variant="secondary"
              className="h-11 px-5"
              onClick={() => {
                close();
                onYes();
              }}
            >
              {yes}
            </Button>
            <Button ref={safe} className="h-11 px-6 font-semibold" onClick={close}>
              {no}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
