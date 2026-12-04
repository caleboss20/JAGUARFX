"use client";
/**
 * Confirmation pop-up for actions that change the account (close, breakeven,
 * exit all, cancel, reset, place order). Prevents costly slips.
 *
 *   const ok = await confirmAction({ title, body, confirmLabel, tone: "loss" });
 *   if (ok) closePosition(...)
 *
 * `confirmAction` can be called from anywhere; <ConfirmHost /> (mounted once in
 * the workspace) renders the dialog. Uses the native <dialog> element, so focus
 * is trapped inside, Esc cancels and screen readers announce it as a dialog.
 * The safe choice ("Keep it" / "Cancel") has focus first, so Enter never
 * confirms by accident.
 */
import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ConfirmRequest = {
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Colour of the confirm button: red for losses / destructive, green for buys. */
  tone?: "loss" | "profit" | "neutral";
  /** Optional "Don't ask me again" checkbox; called with its value when confirmed. */
  dontAskAgain?: (checked: boolean) => void;
  /** Apex: the confirm button stays off until the trader types this (e.g. "12.50"). */
  typeToConfirm?: { text: string; label: string };
};

type Pending = ConfirmRequest & { resolve: (ok: boolean) => void };

let show: ((req: Pending) => void) | null = null;

/** Ask the trader to confirm. Resolves true on confirm, false on cancel / Esc. */
export function confirmAction(req: ConfirmRequest): Promise<boolean> {
  return new Promise((resolve) => {
    // FAIL SAFE: never treat "no dialog available" as a yes. If the styled
    // dialog isn't mounted (e.g. right after a hot reload), ask with the
    // browser's own confirm box instead of going ahead silently.
    if (!show) {
      resolve(
        window.confirm(`${req.title}

Press OK to ${req.confirmLabel.toLowerCase()}.`),
      );
      return;
    }
    show({ ...req, resolve });
  });
}

export function ConfirmHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [skipNext, setSkipNext] = useState(false);
  const [typed, setTyped] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    show = (req) => {
      setSkipNext(false);
      setTyped("");
      setPending(req);
    };
    return () => {
      show = null;
    };
  }, []);

  useEffect(() => {
    if (!pending) return;
    dialogRef.current?.showModal();
    cancelRef.current?.focus();
  }, [pending]);

  /** Typed what was asked (spaces, "$" and a trailing ".00" don't matter). */
  const norm = (x: string) => x.replace(/[\s$,]/g, "").replace(/\.0+$/, "");
  const typedOk = !pending?.typeToConfirm || norm(typed) === norm(pending.typeToConfirm.text);

  function finish(ok: boolean) {
    if (!pending) return;
    if (ok && !typedOk) return;
    if (ok && pending.dontAskAgain) pending.dontAskAgain(skipNext);
    pending.resolve(ok);
    dialogRef.current?.close();
    setPending(null);
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault(); // Esc: resolve as "cancel" through our own path
        finish(false);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) finish(false); // click on the backdrop
      }}
      aria-labelledby="confirm-title"
      className="bg-surface text-foreground border-border m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {pending && (
        <div className="p-5">
          <div className="flex gap-3">
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full",
                pending.tone === "loss"
                  ? "bg-loss/10 text-loss"
                  : pending.tone === "profit"
                    ? "bg-profit/10 text-profit"
                    : "bg-brand/15 text-brand-ink",
              )}
            >
              <AlertTriangle className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id="confirm-title" className="text-[14px] font-semibold">
                {pending.title}
              </h2>
              <div className="text-muted [&_b]:text-foreground mt-1.5 text-[12px] leading-relaxed">
                {pending.body}
              </div>
            </div>
          </div>

          {pending.typeToConfirm && (
            <label className="mt-4 block pl-12 text-[12px]">
              <span className="text-muted">{pending.typeToConfirm.label}</span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                inputMode="decimal"
                autoComplete="off"
                placeholder={pending.typeToConfirm.text}
                aria-label={pending.typeToConfirm.label}
                className="border-border focus:border-brand mt-1.5 h-9 w-full rounded-md border bg-transparent px-2.5 text-[13px] font-semibold tabular-nums outline-none"
              />
            </label>
          )}

          {pending.dontAskAgain && (
            <label className="text-muted mt-4 flex items-center gap-2 pl-12 text-[12px]">
              <input
                type="checkbox"
                checked={skipNext}
                onChange={(e) => setSkipNext(e.target.checked)}
                className="accent-[var(--color-brand)]"
              />
              Don&apos;t ask me again for new orders
            </label>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              ref={cancelRef}
              type="button"
              onClick={() => finish(false)}
              className="border-border hover:bg-foreground/5 h-9 rounded-md border px-4 text-[12px] font-medium"
            >
              {pending.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => finish(true)}
              disabled={!typedOk}
              className={cn(
                "h-9 rounded-md px-4 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-40",
                pending.tone === "loss"
                  ? "bg-loss"
                  : pending.tone === "profit"
                    ? "bg-profit"
                    : "bg-foreground text-background",
              )}
            >
              {pending.confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
