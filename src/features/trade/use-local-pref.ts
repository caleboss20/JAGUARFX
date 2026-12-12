"use client";
/**
 * A tiny persisted UI preference (panel open/closed, panel height...).
 *
 * Backed by localStorage and read with useSyncExternalStore, so:
 *   - the server render and hydration use `fallback` (no hydration mismatch),
 *   - the saved value applies right after hydration,
 *   - every component using the same key stays in sync.
 * If storage is blocked (private mode), it still works for the visit.
 */
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Map<string, Set<() => void>>();
const memory = new Map<string, string>(); // fallback when storage is blocked

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

/** A pref was written outside a hook (from a store module): every hook reading it updates. */
export function prefChanged(key: string) {
  listeners.get(key)?.forEach((l) => l());
}

export function useLocalPref<T extends string | number | boolean>(
  key: string,
  fallback: T,
): [T, (value: T) => void] {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(onChange);
      listeners.set(key, set);
      return () => set.delete(onChange);
    },
    [key],
  );

  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );

  let value = fallback;
  if (raw !== null) {
    if (typeof fallback === "number") {
      const n = Number(raw);
      if (raw.trim() !== "" && Number.isFinite(n)) value = n as T; // damaged: keep the fallback
    } else if (typeof fallback === "boolean") value = (raw === "true") as T;
    else value = raw as T;
  }

  const setValue = useCallback(
    (next: T) => {
      try {
        localStorage.setItem(key, String(next));
      } catch {
        memory.set(key, String(next));
      }
      listeners.get(key)?.forEach((l) => l());
    },
    [key],
  );

  return [value, setValue];
}
