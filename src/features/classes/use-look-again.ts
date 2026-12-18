"use client";
/**
 * Keeps a page fresh by asking the database again every so often: the mentor's
 * list of students (use-members.ts), and a student waiting for an answer
 * (components/join-page.tsx).
 *
 * It asks at once, then every `everyMs`, and once more when the person comes
 * back to the tab. A hidden tab asks nothing, so a page forgotten in the
 * background costs neither their data nor our server.
 *
 * Asking on a timer is a deliberate choice over a live connection: joining is
 * rare, half a minute is soon enough, and there is less that can break.
 */
import { useEffect } from "react";

/**
 * @param look Asks and stores the answer. Keep it stable with useCallback: a
 *   new function asks again straight away.
 * @param everyMs How long between two looks; null looks once and stops.
 */
export function useLookAgain(look: () => unknown, everyMs: number | null) {
  useEffect(() => {
    const ifSeen = () => {
      if (document.visibilityState === "visible") void look();
    };
    ifSeen();
    if (everyMs === null) return;
    const timer = window.setInterval(ifSeen, everyMs);
    document.addEventListener("visibilitychange", ifSeen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ifSeen);
    };
  }, [look, everyMs]);
}
