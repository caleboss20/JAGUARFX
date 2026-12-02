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
    <div className="border-border bg-brand/10 flex items-center gap-3 border-b px-4 py-2">
      <p className="flex flex-1 items-start gap-2.5 text-[12.5px]">
        <Sparkles className="text-brand-ink mt-0.5 size-4 shrink-0" />
        <span>
          <strong className="font-semibold">Ready to trade today?</strong>{" "}
          <span className="text-muted">
            Check the news, review your plan and reset your mindset before your first trade.
          </span>
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          disabled
          className="border-border bg-surface text-muted flex h-8 items-center gap-2 rounded-md border px-3 text-[12.5px]"
          title="The pre-market routine checklist is coming soon"
        >
          Pre-market routine
          <span className="bg-surface-raised rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase">
            Soon
          </span>
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="bg-foreground text-background hover:bg-foreground/85 h-8 rounded-md px-3 text-[12.5px] font-medium transition-colors"
        >
          Start session
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="text-muted hover:text-foreground grid size-9 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
