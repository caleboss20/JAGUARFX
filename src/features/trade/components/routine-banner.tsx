"use client";
/**
 * "Ready to trade?" banner shown at the start of a session (idea from EdgeFlo).
 *
 * Piece 1: a reminder you can dismiss for this browser session. The real
 * pre-market routine (a checklist you must tick before trading) comes later,
 * so its button is shown but marked "Soon".
 */
import { Sparkles, X } from "lucide-react";
import { useSyncExternalStore } from "react";

const KEY = "jaguar-routine-dismissed";

// sessionStorage-backed flag: dismissed until the tab is closed.
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
function isDismissed() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
function dismiss() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage blocked: the banner simply comes back on reload.
  }
  listeners.forEach((l) => l());
}

export function RoutineBanner() {
  // Server snapshot = dismissed, so the banner never flashes in and back out.
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => true);
  if (dismissed) return null;

  return (
    <div className="border-border bg-brand/10 flex h-9 shrink-0 items-center gap-3 border-b px-4">
      <p className="flex min-w-0 flex-1 items-center gap-2 truncate text-[12px]">
        <Sparkles className="text-brand-ink size-3.5 shrink-0" />
        <span className="truncate">
          <strong className="font-semibold">Ready to trade today?</strong>{" "}
          <span className="text-muted">
            Check the news, review your plan and reset your mindset before your first trade.
          </span>
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={dismiss}
          className="bg-foreground text-background hover:bg-foreground/85 h-6 rounded-md px-2.5 text-[11.5px] font-medium transition-colors"
        >
          Start session
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="text-muted hover:text-foreground grid size-6 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
