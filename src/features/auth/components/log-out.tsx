"use client";
/**
 * Logging out, the same everywhere: a click only asks, because the button sits
 * close to others and a slip would put all of someone's work away (the founder,
 * 18 Dec 2026). Every "Log out" in Jaguar uses one of these two, and nothing
 * else calls signOut() from a click.
 *
 *   LogOutButton   a button with its question
 *   LogOutDialog   the question alone, for a menu that closes when it is clicked
 */
import { LogOut } from "lucide-react";
import { useRef, type Ref } from "react";
import { AskDialog } from "@/components/ui/ask-dialog";
import { signOut } from "../auth-store";

export function LogOutDialog({ ref }: { ref: Ref<HTMLDialogElement> }) {
  return (
    <AskDialog
      ref={ref}
      title="Log out of Jaguar?"
      // What really happens: data-owner.ts puts the data away, signOut ends this browser's alerts.
      text="Your trades, journal and notes come back when you log in again. Until then, this device gets no alerts."
      yes="Log out"
      no="Stay logged in"
      onYes={() => void signOut()}
    />
  );
}

export function LogOutButton({ className, iconClass }: { className: string; iconClass: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={className}>
        <LogOut className={iconClass} aria-hidden />
        Log out
      </button>
      <LogOutDialog ref={dialog} />
    </>
  );
}
