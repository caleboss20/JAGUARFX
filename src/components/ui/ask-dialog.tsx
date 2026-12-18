"use client";
/**
 * "Are you sure?", in a window over the page. It stops a slip: the rest of the
 * page can't be clicked, the safe answer has the focus (so Enter never says yes
 * by accident), and Escape or a click outside changes nothing.
 *
 * The caller decides when it opens, with a ref to the <dialog>:
 *
 *   const dialog = useRef<HTMLDialogElement>(null);
 *   <button onClick={() => dialog.current?.showModal()}>Leave</button>
 *   <AskDialog ref={dialog} title="Leave?" ... onYes={leave} />
 *
 * On the trading page use confirm-dialog.tsx instead: it can be called from code
 * and has the extras an order needs.
 */
import { useId, type Ref } from "react";
import { Button } from "./button";

/**
 * Without it the window opens on its first button, the risky one, and Enter says
 * yes. React's own autoFocus doesn't help: it focuses once, while the window is
 * still closed, and never writes the attribute that the browser looks for.
 */
const focusFirst = (button: HTMLButtonElement | null) => button?.setAttribute("autofocus", "");

export function AskDialog({
  ref,
  title,
  text,
  yes,
  no,
  onYes,
}: {
  ref: Ref<HTMLDialogElement>;
  /** The question, naming who or what it is about: "Leave London Session Class?" */
  title: string;
  /** What happens then, and how to undo it. */
  text: string;
  yes: string;
  /** The safe answer. */
  no: string;
  onYes: () => void;
}) {
  const titleId = useId();
  const textId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={textId}
      // A click on the dark backdrop counts as a click on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="bg-surface text-foreground m-auto w-[min(440px,calc(100vw-2rem))] rounded-3xl p-0 text-left backdrop:bg-black/50"
    >
      {/* Closes on either answer: the browser does that for a form in a dialog */}
      <form method="dialog" className="p-7">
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
          <Button type="submit" variant="secondary" className="h-11 px-5" onClick={onYes}>
            {yes}
          </Button>
          <Button type="submit" ref={focusFirst} className="h-11 px-6 font-semibold">
            {no}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
