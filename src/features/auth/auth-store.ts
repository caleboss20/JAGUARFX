"use client";
/**
 * Who is signed in, for any component: `useAccount()`.
 *
 *   undefined  still checking (first moment after the page loads)
 *   null       nobody (the platform sends them to sign up: account-gate.tsx)
 *   Account    signed in
 *
 * Also tells when you arrive from a "reset your password" email link.
 */
import { useSyncExternalStore } from "react";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { GUEST, switchDataOwner } from "./data-owner";
import { forgetThisDevice } from "@/features/push/push-client";

export type Account = { id: string; email: string; name: string; avatar: string | null };

let current: Account | null | undefined = undefined;
let recovering = false;
let started = false;
const listeners = new Set<() => void>();

function toAccount(u: User | null | undefined): Account | null {
  if (!u) return null;
  const name = String(u.user_metadata?.name ?? "").trim();
  const avatar =
    typeof u.user_metadata?.avatar_url === "string" ? u.user_metadata.avatar_url : null;
  return { id: u.id, email: u.email ?? "", name: name || (u.email ?? "").split("@")[0], avatar };
}

function set(next: Account | null) {
  const same =
    current !== undefined &&
    (current === next ||
      (current &&
        next &&
        current.id === next.id &&
        current.name === next.name &&
        current.avatar === next.avatar));
  current = next;
  if (giveDataTo(next?.id ?? GUEST)) return; // the page reloads with the right data
  if (!same) listeners.forEach((l) => l());
}

/** Pages where a full page load follows anyway (after logging in). */
const AUTH_PAGES = ["/login", "/signup", "/reset-password"];

/**
 * Put the right account's practice data in this browser (data-owner.ts).
 * When it changed, reload so every screen shows that account's data (except on
 * the log in pages, where a full page load follows). True when reloading.
 */
function giveDataTo(owner: string): boolean {
  let result;
  try {
    result = switchDataOwner(window.localStorage, owner);
  } catch {
    return false; // storage blocked or full: keep going with what's there
  }
  if (result !== "switched" || AUTH_PAGES.includes(window.location.pathname)) return false;
  window.location.reload();
  return true;
}

function start() {
  if (started) return;
  started = true;
  const sb = supabase();
  if (!sb) {
    set(null);
    return;
  }
  const check = async () => {
    const { data, error } = await sb.auth.getSession();
    // Offline with an old session isn't "logged out": keep checking.
    if (error && isAuthRetryableFetchError(error)) window.setTimeout(check, 5000);
    else set(toAccount(data.session?.user));
  };
  void check();
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") return; // check() has it, with the reason when there's none
    if (event === "PASSWORD_RECOVERY") recovering = true;
    set(toAccount(session?.user));
  });
}

function subscribe(l: () => void) {
  start();
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAccount(): Account | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  );
}

/** True after opening a "reset your password" link (until the new password is saved). */
export function cameToResetPassword() {
  return recovering;
}
export function doneResetting() {
  recovering = false;
}

export async function signOut() {
  // This browser stops getting your Hunt alerts first (it needs you signed in).
  await forgetThisDevice();
  await supabase()?.auth.signOut();
  set(null);
}
