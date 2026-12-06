/**
 * What you came to Jaguar for, asked on your first visit: prop-firm
 * challenges only, or everything (Cub, Wild, Apex, Hunt...). "challenges"
 * opens on Challenges and keeps the levels out of the way until you ask.
 * Saved in this browser; changed in Settings.
 */
import { useSyncExternalStore } from "react";

export type Focus = "challenges" | "everything";
const KEY = "jaguar-focus";
const listeners = new Set<() => void>();

export function readFocus(): Focus | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "challenges" || v === "everything" ? v : null;
  } catch {
    return null;
  }
}

export function setFocus(f: Focus) {
  try {
    localStorage.setItem(KEY, f);
  } catch {}
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** "unknown" on the server and before the first read. */
export function useFocus(): Focus | null | "unknown" {
  return useSyncExternalStore(subscribe, readFocus, () => "unknown" as const);
}
