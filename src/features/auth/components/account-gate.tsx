"use client";
/**
 * The platform is for people with an account: anyone else goes to sign up (or
 * log in, when this browser has had an account before) and comes back to the
 * page they wanted. What a guest practised here earlier moves into their new
 * account (data-owner.ts).
 *
 * This keeps the pages tidy; it isn't what keeps data safe. There is nothing
 * private in the pages themselves, and saved rows are protected in Supabase by
 * row level security.
 *
 * With no Supabase keys (a fresh clone, tests) nobody can log in, so the gate
 * is open and Jaguar runs as a guest.
 */
import { useEffect, useState } from "react";
import { Logo } from "@/components/layout/logo";
import { accountsOn } from "@/lib/supabase";
import { useAccount } from "../auth-store";
import { hadAccount } from "../data-owner";

export function AccountGate({ children }: { children: React.ReactNode }) {
  return accountsOn ? <Gate>{children}</Gate> : children;
}

function Gate({ children }: { children: React.ReactNode }) {
  const account = useAccount();

  useEffect(() => {
    if (account !== null) return;
    // Phones see "open Jaguar on a bigger screen" instead (platform layout).
    const wide = window.matchMedia("(min-width: 768px)");
    const leave = () => {
      if (!wide.matches) return;
      const { pathname, search, hash } = window.location;
      let page = "/signup";
      try {
        if (hadAccount(window.localStorage)) page = "/login";
      } catch {} // storage blocked
      window.location.replace(`${page}?next=${encodeURIComponent(pathname + search + hash)}`);
    };
    leave();
    wide.addEventListener("change", leave);
    return () => wide.removeEventListener("change", leave);
  }, [account]);

  return account ? children : <Waiting />;
}

/** Usually gone before you see it: the check reads this browser first. */
function Waiting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-4" role="status">
      <Logo />
      <span className="sr-only">Opening Jaguar</span>
      {slow && (
        <p className="text-muted text-sm">
          Still checking your account. If you&apos;re offline, this finishes when you&apos;re back.
        </p>
      )}
    </div>
  );
}
