import { useSyncExternalStore } from "react";

/**
 * The current time, rounded to the minute, that updates on its own.
 * Keeps components pure (no Date.now() during render) and re-renders at most
 * once a minute: enough for "2 days ago" or "12 min left on your break".
 * The server renders with 0 (time unknown).
 */
const MINUTE = 60_000;
const subscribe = (onChange: () => void) => {
  const id = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(id);
};
const read = () => Math.floor(Date.now() / MINUTE) * MINUTE;

export function useNow(): number {
  return useSyncExternalStore(subscribe, read, () => 0);
}
